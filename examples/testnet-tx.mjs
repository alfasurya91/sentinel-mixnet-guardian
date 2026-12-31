#!/usr/bin/env node
// Optional end-to-end demo (added 31 Dec 2026): ONE zero-value
// self-transfer on BSC *testnet* (chain 97), signed locally (pure-JS signer below) with a
// dedicated throwaway testnet wallet, broadcast and receipt-checked
// through the Nym mixnet via GuardedTransport.
//
// The guardian itself stays read-only and never signs (src/ has no
// signing code). This example is the wallet-side action a hook would
// release on ALLOW, showing the broadcast path can also go private.
//
// Safety: testnet only (hard chainId=97 check), value 0, key read from
// ~/.sentinel-testnet/wallet.json (0600, never committed, never
// printed; signing is pure JS in this process). If the wallet
// has no tBNB (faucet needed), exits with that blocker — it never
// buys anything and never touches mainnet or real funds.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ECHO_URLS } from '../src/config.mjs';
import { GuardedTransport } from '../src/transport.mjs';
import { root, setupWithRotation, fileBaselineCache } from '../src/setup.mjs';

const RPC = process.env.BSC_TESTNET_RPC_URL || 'https://bsc-testnet-rpc.publicnode.com';
const rpcBody = (method, params = []) => ({
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});


// --- Minimal local legacy-tx signer (EIP-155), no external deps ---
// keccak-256 + secp256k1 + RLP in pure JS so the throwaway testnet key
// never leaves this process (no argv/env/stdin to another binary).
const RC=[0x0000000000000001n,0x0000000000008082n,0x800000000000808an,0x8000000080008000n,0x000000000000808bn,0x0000000080000001n,0x8000000080008081n,0x8000000000008009n,0x000000000000008an,0x0000000000000088n,0x0000000080008009n,0x000000008000000an,0x000000008000808bn,0x800000000000008bn,0x8000000000008089n,0x8000000000008003n,0x8000000000008002n,0x8000000000000080n,0x000000000000800an,0x800000008000000an,0x8000000080008081n,0x8000000000008080n,0x0000000080000001n,0x8000000080008008n];
const ROT=[[0,36,3,41,18],[1,44,10,45,2],[62,6,43,15,61],[28,55,25,21,56],[27,20,39,8,14]];
const MASK64=(1n<<64n)-1n;
const rol64=(x,n)=>n===0?x:(((x<<BigInt(n))|(x>>BigInt(64-n)))&MASK64);
function keccakF(s){for(let round=0;round<24;round++){const C=[],D=[];for(let x=0;x<5;x++)C[x]=s[x]^s[x+5]^s[x+10]^s[x+15]^s[x+20];for(let x=0;x<5;x++)D[x]=C[(x+4)%5]^rol64(C[(x+1)%5],1);for(let x=0;x<5;x++)for(let y=0;y<5;y++)s[x+5*y]^=D[x];const B=new Array(25);for(let x=0;x<5;x++)for(let y=0;y<5;y++)B[y+5*((2*x+3*y)%5)]=rol64(s[x+5*y],ROT[x][y]);for(let x=0;x<5;x++)for(let y=0;y<5;y++)s[x+5*y]=(B[x+5*y]^((~B[(x+1)%5+5*y])&B[(x+2)%5+5*y]))&MASK64;s[0]^=RC[round];}}
function keccak256(buf){const rate=136;const s=new Array(25).fill(0n);const padded=Buffer.alloc(Math.ceil((buf.length+1)/rate)*rate);buf.copy(padded);padded[buf.length]^=0x01;padded[padded.length-1]^=0x80;for(let off=0;off<padded.length;off+=rate){for(let i=0;i<rate/8;i++){let lane=0n;for(let j=7;j>=0;j--)lane=(lane<<8n)|BigInt(padded[off+i*8+j]);s[i]^=lane;}keccakF(s);}const out=Buffer.alloc(32);for(let i=0;i<4;i++){let lane=s[i];for(let j=0;j<8;j++){out[i*8+j]=Number(lane&0xffn);lane>>=8n;}}return out;}
const P_FIELD=(1n<<256n)-(1n<<32n)-977n;
const N_ORDER=0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G_POINT=[0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const modN=(a,m)=>((a%m)+m)%m;
const invMod=(a,m)=>{let[a1,b1]=[modN(a,m),m],x=1n,y=0n;while(b1){const q=a1/b1;[a1,b1]=[b1,a1-q*b1];[x,y]=[y,x-q*y];}return modN(x,m);};
const ecAdd=(A,B)=>{if(!A)return B;if(!B)return A;const[x1,y1]=A,[x2,y2]=B;if(x1===x2&&modN(y1+y2,P_FIELD)===0n)return null;const l=x1===x2?modN(3n*x1*x1*invMod(2n*y1,P_FIELD),P_FIELD):modN((y2-y1)*invMod(x2-x1,P_FIELD),P_FIELD);const x3=modN(l*l-x1-x2,P_FIELD);return[x3,modN(l*(x1-x3)-y1,P_FIELD)];};
const ecMul=(k,Pt=G_POINT)=>{let R=null,A=Pt;while(k){if(k&1n)R=ecAdd(R,A);A=ecAdd(A,A);k>>=1n;}return R;};
function rlp(item){
  if(Array.isArray(item)){const payload=Buffer.concat(item.map(rlp));return Buffer.concat([rlpLen(payload.length,0xc0),payload]);}
  const buf=Buffer.isBuffer(item)?item:bigIntBytes(item);
  if(buf.length===1&&buf[0]<0x80)return buf;
  return Buffer.concat([rlpLen(buf.length,0x80),buf]);
}
function rlpLen(len,offset){if(len<56)return Buffer.from([offset+len]);const b=bigIntBytes(BigInt(len));return Buffer.concat([Buffer.from([offset+55+b.length]),b]);}
function bigIntBytes(v){if(v===0n)return Buffer.alloc(0);let hex=v.toString(16);if(hex.length%2)hex='0'+hex;return Buffer.from(hex,'hex');}
function signLegacyTx({nonce,gasPrice,gasLimit,to,value,chainId},privateKeyHex){
  const unsigned=[BigInt(nonce),gasPrice,BigInt(gasLimit),Buffer.from(to.slice(2),'hex'),value,Buffer.alloc(0),BigInt(chainId),0n,0n];
  const hash=keccak256(rlp(unsigned));
  const d=BigInt(privateKeyHex.startsWith('0x')?privateKeyHex:'0x'+privateKeyHex);
  const z=BigInt('0x'+hash.toString('hex'));
  while(true){
    const k=modN(BigInt('0x'+randomBytes(32).toString('hex')),N_ORDER-1n)+1n;
    const R=ecMul(k);const r=modN(R[0],N_ORDER);if(!r)continue;
    let s=modN(invMod(k,N_ORDER)*(z+r*d),N_ORDER);if(!s)continue;
    let rec=Number(R[1]&1n);if(s>N_ORDER/2n){s=N_ORDER-s;rec^=1;}
    const v=BigInt(chainId)*2n+35n+BigInt(rec);
    const signed=[BigInt(nonce),gasPrice,BigInt(gasLimit),Buffer.from(to.slice(2),'hex'),value,Buffer.alloc(0),v,r,s];
    return '0x'+rlp(signed).toString('hex');
  }
}

async function main() {
  const keyFile = join(homedir(), '.sentinel-testnet', 'wallet.json');
  if (!existsSync(keyFile)) throw new Error(`no testnet wallet at ${keyFile} — create one with: cast wallet new --json > ${keyFile} (chmod 600)`);
  const wallet = JSON.parse(readFileSync(keyFile, 'utf8'));
  const entry = Array.isArray(wallet) ? wallet[0] : wallet;
  const address = entry.address;
  const privateKey = entry.private_key || entry.privateKey;
  if (!address || !privateKey) throw new Error('wallet file missing address/private_key');
  console.log(`testnet wallet: ${address} (key stays in ${keyFile})`);

  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  const transport = new GuardedTransport({ mixFetch, echoUrls: ECHO_URLS, baselineCache: fileBaselineCache() });
  await transport.baselineEcho();
  const { gateway } = await setupWithRotation(setupMixTunnel);
  const proof = await transport.proveTunnel();
  console.log(`tunnel via ${gateway.host}, exit ${proof.ip}, proven=${proof.proven}`);
  if (!proof.proven) throw new Error('tunnel not proven — BLOCK, no broadcast');

  const rpc = async (flow, method, params = []) => {
    const r = await transport.guardedFetch(flow, RPC, rpcBody(method, params), 90_000);
    const body = JSON.parse(r.text);
    if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result;
  };

  const chainId = Number(BigInt(await rpc('tx-chainId', 'eth_chainId')));
  if (chainId !== 97) throw new Error(`unexpected chainId ${chainId}, expected 97 (BSC testnet) — refusing`);
  const balance = BigInt(await rpc('tx-balance', 'eth_getBalance', [address, 'latest']));
  console.log(`chainId=97 balance=${Number(balance) / 1e18} tBNB`);
  if (balance === 0n) {
    console.log(`BLOCKER: wallet has 0 tBNB. Fund ${address} from a BSC testnet faucet, then re-run. Nothing was sent.`);
    process.exit(3);
  }
  const nonce = Number(BigInt(await rpc('tx-nonce', 'eth_getTransactionCount', [address, 'latest'])));
  const gasPrice = BigInt(await rpc('tx-gasPrice', 'eth_gasPrice'));

  const raw = signLegacyTx({ nonce, gasPrice, gasLimit: 21000, to: address, value: 0n, chainId: 97 }, privateKey);
  console.log(`signed locally (nonce=${nonce}, gasPrice=${gasPrice} wei, value=0, to=self)`);

  const hash = await rpc('tx-broadcast', 'eth_sendRawTransaction', [raw]);
  console.log(`broadcast via mixnet: ${hash}`);
  let receipt = null;
  for (let i = 0; i < 30 && !receipt; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    receipt = await rpc('tx-receipt', 'eth_getTransactionReceipt', [hash]);
  }
  const evidence = {
    generatedAt: new Date().toISOString(), chain: 'BSC testnet', chainId: 97,
    from: address, to: address, valueWei: '0', nonce, hash,
    receipt: receipt && { status: receipt.status, blockNumber: Number(BigInt(receipt.blockNumber)), gasUsed: Number(BigInt(receipt.gasUsed)) },
    broadcastTransport: 'Nym mixnet via GuardedTransport (exit IP proven before broadcast)',
    exitIp: proof.ip, gateway: gateway.host,
    explorer: `https://testnet.bscscan.com/tx/${hash}`,
    counts: transport.counts(),
  };
  writeFileSync(join(root, 'evidence', 'testnet-tx.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  if (!receipt || receipt.status !== '0x1') process.exit(1);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
