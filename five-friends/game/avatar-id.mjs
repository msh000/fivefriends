export const avatarLimit=32*1024;
export const avatarSizes=[256,192,128];
export const customAvatar=id=>typeof id==='string'&&/^av_[a-f0-9]{64}$/.test(id);
export const presetAvatar=id=>Number.isInteger(id)&&id>=0&&id<10;
