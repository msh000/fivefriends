import {useEffect,useRef,useState} from 'react';
import {Portrait,usePortraits} from './portraits.jsx';
import {readSetting,writeSetting} from './client-storage.mjs';
import {compressAvatar,uploadAvatar} from './avatar-photo.mjs';
import {customAvatar,presetAvatar} from '../game/avatar-id.mjs';

export function savedAvatar(){
 const saved=readSetting('ftAvatar');
 return customAvatar(saved)?saved:presetAvatar(Number(saved))?Number(saved):0;
}

export function AvatarPicker({avatar,onChange,busy}){
 const portraits=usePortraits(),file=useRef(null),dialog=useRef(null);
 const [photo,setPhoto]=useState(()=>customAvatar(avatar)?avatar:readSetting('ftLastPhoto'));
 const [preview,setPreview]=useState(null),[pending,setPending]=useState(''),[error,setError]=useState('');
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview]);
 function choose(id){writeSetting('ftAvatar',id);onChange(id)}
 async function select(e){
  const image=e.target.files?.[0];e.target.value='';
  if(!image)return;
  setError('');setPending('正在压缩…');dialog.current.showModal();
  try{
   const blob=await compressAvatar(image);
   if(dialog.current?.open)setPreview({blob,url:URL.createObjectURL(blob)});
  }catch(err){setError(err.message)}finally{setPending('')}
 }
 async function confirm(){
  setPending('正在上传…');setError('');
  try{
   const id=await uploadAvatar(preview.blob);
   writeSetting('ftLastPhoto',id);setPhoto(id);choose(id);dialog.current.close();
  }catch(err){setError(err.name==='Error'?err.message:'上传失败，请检查网络或重新入场后再试。')}finally{setPending('')}
 }
 return <>
  <fieldset className="avatarPicker" disabled={busy}>
   <legend>我的头像<strong className="skyChosen">{customAvatar(avatar)?'自定义':portraits[avatar]}</strong></legend>
   {portraits.map((name,i)=><button type="button" key={i} aria-label={name} title={name} aria-pressed={avatar===i} onClick={()=>choose(i)}><Portrait id={i}/></button>)}
  </fieldset>
  <div className="photoRow">
   {customAvatar(photo)&&<button type="button" aria-label="使用上次上传的头像" aria-pressed={avatar===photo} disabled={busy} onClick={()=>choose(photo)}><Portrait id={photo}/></button>}
   <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="选择头像图片" onChange={select}/>
   <button className="photoChoose" type="button" disabled={busy||!!pending} onClick={()=>file.current.click()}>
    <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true"><path d="M3 7H7L9 4H15L17 7H21V20H3Z"/><circle cx="12" cy="13" r="4"/></svg>
    {customAvatar(photo)?'更换图片':'上传头像'}<small>自动压缩</small>
   </button>
  </div>
  <dialog ref={dialog} className="tableConfirmation avatarPreview" aria-label="自定义头像" onCancel={e=>{if(pending)e.preventDefault()}} onClose={()=>{setPreview(null);setError('')}}>
   <h2>自定义头像</h2>
   {preview&&<><img src={preview.url} alt="头像裁切预览"/><p>居中裁切 · {(preview.blob.size/1024).toFixed(1)} KB<br/>确认后上传，同桌玩家可见。</p></>}
   {pending&&<p role="status">{pending}</p>}{error&&<p role="alert">{error}</p>}
   <div className="decisionButtons"><button type="button" disabled={!!pending} onClick={()=>dialog.current.close()}>取消</button>
   {preview&&<button type="button" className="gold" disabled={!!pending} onClick={confirm}>上传并使用</button>}</div>
  </dialog>
 </>;
}
