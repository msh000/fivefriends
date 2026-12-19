import {avatarLimit,avatarSizes,customAvatar} from '../game/avatar-id.mjs';

// Some canvas encoders emit EXIF and Photoshop metadata even for a new canvas.
export async function stripMetadata(blob){
 const b=new Uint8Array(await blob.arrayBuffer());
 const parts=[b.subarray(0,2)];
 for(let i=2;i+4<b.length;){
  const tag=b[i+1];
  if(tag===0xda){parts.push(b.subarray(i));return new Blob(parts,{type:'image/jpeg'})}
  const n=b[i+2]*256+b[i+3];
  if(b[i]!==255||n<2||i+2+n>b.length)break;
  if(tag!==0xfe&&!(tag>=0xe1&&tag<=0xef))parts.push(b.subarray(i,i+2+n));
  i+=2+n;
 }
 throw Error('图片编码失败，请更换图片。');
}

export async function compressAvatar(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片。');
 if(file.size>32*1024*1024)throw Error('原图超过 32 MB，请换一张小些的图片。');
 const src=URL.createObjectURL(file),img=new Image();
 try{
  img.src=src;
  try{await img.decode()}catch{throw Error('图片无法读取，请换一张试试。')}
  const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h);
  if(!side)throw Error('图片尺寸不正确。');
  const canvas=document.createElement('canvas');
  for(const size of avatarSizes){
   canvas.width=canvas.height=size;
   const ctx=canvas.getContext('2d',{alpha:false});
   ctx.fillStyle='#e9eff7';ctx.fillRect(0,0,size,size);
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(img,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
   for(const quality of [.9,.78,.65,.5]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob?.size&&blob.size<=avatarLimit)return stripMetadata(blob);
   }
  }
  throw Error('压缩失败，请换一张图片。');
 }finally{URL.revokeObjectURL(src);img.removeAttribute('src')}
}

export async function uploadAvatar(blob){
 const response=await fetch('/api/avatar',{method:'POST',body:blob,signal:AbortSignal.timeout(20000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!customAvatar(data.avatar))throw Error(data.error||'上传失败，请刷新后重试。');
 return data.avatar;
}
