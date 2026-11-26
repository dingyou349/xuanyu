/** The 3.13 reference keeps already-selected inert options available to clear. */
export function pdExtensionOptionInertReason(
  type:number,projection:string,group:'pdSignificators'|'pdPromissorTypes',value:string,
):string {
  if(type===0&&projection==='horosa_legacy')
    return '经典原方法在黄道制下不使用这些扩展';
  if(group==='pdSignificators'&&['Desc','IC'].includes(value)) {
    if(type===1&&['ptolemy','placidus','regiomontanus','campanus','morinus','horizontal','koch'].includes(projection))
      return '此世俗核已包含四轴应星，重复勾选不起作用';
    if(type===4&&projection!=='in_zodiaco_lon')
      return 'Field Plane 已包含四轴应星，重复勾选不起作用';
  }
  return '';
}
