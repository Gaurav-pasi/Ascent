(async function(){
'use strict';
const el=id=>document.getElementById(id), enc=new TextEncoder(),dec=new TextDecoder(), cryptoAPI=crypto.subtle;
const storageID="ascent.campaign.v1";
const form=el('unlock'),msg=el('message'),field=el('pass'),enter=el("enter");
if(!cryptoAPI){msg.textContent='Use the secure GitHub Pages link to open your world.';return}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{el('foot')&&(el('foot').textContent="Offline setup failed. Reopen while online.")});
function vault(action,item){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("ascent-keys",1);
  req.onupgradeneeded=()=>req.result.createObjectStore("keys");
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('keys',action==='get'?'readonly':'readwrite');
   const s=tx.objectStore('keys');
   const result=action==='put'?s.put(item,'local'):s[action]('local');
   tx.oncomplete=()=>{db.close();resolve(result.result)};
   tx.onabort=()=>{db.close();reject(tx.error)};
  };
 });
}
const derive=(secret,salt)=>cryptoAPI.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},secret,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const settings=(iv,scope)=>({name:'AES-GCM',iv,additionalData:enc.encode('DQ-'+scope+'-v1')});
const to64=b=>{let str='';for(let i=0;i<b.length;i+=8192)str+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(str)};
const from64=str=>Uint8Array.from(atob(str),x=>x.charCodeAt(0));
async function createCampaign(secret){
 const key=await derive(secret,enc.encode('Ascent-independent-save-v1'));
 async function seal(text){
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const bytes=await cryptoAPI.encrypt(settings(iv,'save'),key,enc.encode(text));
   return 'DQ1.'+to64(iv)+'.'+to64(new Uint8Array(bytes));
 }
 async function open(s){
   const parts=s.trim().split('.');
   if(parts[0]!=='DQ1'||parts.length!==3)throw Error('Invalid file');
   return JSON.parse(dec.decode(await cryptoAPI.decrypt(settings(from64(parts[1]),'save'),key,from64(parts[2]))));
 }
 const initial=localStorage.getItem(storageID);
 let state=null;
 if(initial){
   try{state=await open(initial)}
   catch{throw Error('Could not open your existing save. It has been left untouched.')}
 }
 let last=initial,queue=Promise.resolve(true);
 function save(data){
   const snapshot=JSON.stringify(data);
   queue=queue.then(async()=>{
     const encrypted=await seal(snapshot);
     if(localStorage.getItem(storageID)!==last)throw Error('Another tab changed your save. Back up and reload.');
     localStorage.setItem(storageID,encrypted);
     last=encrypted;
     return true;
   }).catch(err=>{
     const warning=el('sync');if(warning){warning.hidden=false;warning.textContent=err.message.startsWith("Another")?err.message:"Save failed. Export a backup in Settings."}
     return false;
   });
   return queue;
 }
 async function lock(){
   if(!await queue)throw Error('Save failed. Export a backup first.');
   await vault('delete');
   location.reload();
 }
 return {state,save,lock,seal,open};
}
async function enterWorld(secret,remember){
 enter.disabled=true;msg.textContent="Unlocking…";
 try{
   const response=await fetch('./world.bin',{cache:'no-store'});
   if(!response.ok)throw Error('Could not load the world. Try again online.');
   const pack=new Uint8Array(await response.arrayBuffer());
   const key=await derive(secret,pack.slice(0,16));
   const decoded=await cryptoAPI.decrypt(settings(pack.slice(16,28),'game'),key,pack.subarray(28)).catch(()=>{throw Error('Key didn’t match. Check it and try again.')});
   const {body,css,js}=JSON.parse(dec.decode(decoded));
   const campaign=await createCampaign(secret);
   if(remember===true)await vault('put',secret).catch(()=>{campaign.temporary=true});
   if(remember===false)await vault('delete').catch(()=>{});
   field.value="";
   const style=document.createElement('style');style.textContent=css;document.head.append(style);
   document.body.className="";document.body.innerHTML=body;
   window.questVault=campaign;
   const script=document.createElement('script');
   script.src=URL.createObjectURL(new Blob([js],{type:"text/javascript"}));
   script.onload=()=>URL.revokeObjectURL(script.src);
   document.body.append(script);
 }catch(err){
   msg.textContent=err.name==='Error'?err.message:'Could not open. Check the connection and device storage.';
   enter.disabled=false;
 }
}
el('see').onclick=()=>{
 const hidden=field.type==='password';
 field.type=hidden?'text':'password';
 el('see').setAttribute('aria-label',hidden?'Hide key':'Show key');
 el('see').classList.toggle('active',hidden);
};
form.onsubmit=async e=>{
 e.preventDefault();if(enter.disabled)return;
 const raw=field.value.trim().toLowerCase().replace(/[\s–—-]/g,'');
 if(!/^[a-f0-9]{36}$/.test(raw)){msg.textContent="Enter all six groups of the adventure key.";return}
 const secret=await cryptoAPI.importKey('raw',enc.encode(raw.match(/.{6}/g).join('-')),'PBKDF2',false,['deriveKey']);
 await enterWorld(secret,el("remember").checked);
};
enter.disabled=true;
try{const cached=await vault("get");if(cached)await enterWorld(cached,null)}catch{}
enter.disabled=false;
})();
