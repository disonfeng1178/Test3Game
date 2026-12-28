const fs=require('fs'), path=require('path');
const dir=path.join(__dirname,'modules');
const tables=['nandu','body','mz','shenfen','zmmz','zm_position','state','action','cangjg','gong','gong_up','ronghe','liangf_buff','liangf_effect','local','local_find','shou','shou_up','shou_pk','caiy_days','caiy','lingc','dany','shou_fit','shou_fitadd','shouhe','pmh','zhuc','lingq','lingq_up','renw','jw_event','jiaoq','photo','shilian','shilian_fit','youl_rate','youl','mij','mij_poz','mij_pk','mij_pk_fit','mij_box','mij_type','leit','leit_des','baow','baow_up','cangbg','zmcy','lucky','ai','action_event','tcbz','symk','symk_xm','yih','shenq','shenq_up','zmjd','zmjd_bh','zmjd_lgbd','zmjd_ym','zmjd_ymjl','zmjd_zf','zmjd_pz','lingy','xddh','xddh_jl','tfsj','tfsj_xz','xbjl','danji','gonggao','dhm'];
const out={};
for(const t of tables){
  try{
    let src=fs.readFileSync(path.join(dir,'xxrs_'+t+'.js'),'utf8');
    let start=src.search(/(?:a|t|e)\.exports\s*=\s*/);
    if(start<0){ console.log('FAIL',t,'no exports'); continue; }
    let body=src.slice(src.indexOf('=',start)+1);
    let end=body.search(/\ncc\._RF\.pop\(\);/);
    body=body.slice(0,end).trim().replace(/;$/,'');
    out['xxrs_'+t]=(new Function('return ('+body+');'))();
    const v=out['xxrs_'+t];
    console.log('xxrs_'+t, Array.isArray(v)?v.length:Object.keys(v).length);
  }catch(e){ console.log('FAIL',t,e.message); }
}
fs.writeFileSync(path.join(__dirname,'data/tables.json'), JSON.stringify(out));
