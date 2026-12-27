import {readJson,writeJson} from '../lib/cms-store.mjs';
const pcState='cms/integrations/inquiry-pc-state.json';
async function pcSync(req,res,action){
  const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!checkToken(token,process.env.INQUIRY_PC_SYNC_HASH))throw new CmsError('연결 인증이 필요합니다.',401);
  res.setHeader('Cache-Control','private, no-store');
  const all=await allInquiries();
  const fingerprint=createHash('sha256').update(JSON.stringify(all.map(r=>[r.id,r.revision]).sort())).digest('hex');
  const {value:last,version}=await readJson(pcState);
  if(req.method==='GET'&&action==='pc-check'){
    if(last&&last.fingerprint===fingerprint&&Date.now()-Date.parse(last.checked)>240000){
      await writeJson(pcState,{...last,checked:new Date().toISOString()},version);
    }
    return json(res,{fingerprint,total:all.length,ready:last?.fingerprint===fingerprint});
  }
  if(req.method!=='POST'||!['pc-merge','pc-verify'].includes(action))throw new CmsError('잘못된 요청입니다.',400);
  if(req.headers['x-inquiry-version']!==fingerprint)throw new CmsError('접수 내용 변경',409);
  const bytes=await readWorkbookBody(req);
  // Only compare current records. Never remove workbook rows for missing/expired leads.
  const baseline=Object.fromEntries(all.filter(r=>last?.rows?.[r.id]).map(r=>[r.id,last.rows[r.id]]));
  const result=mergeInquiryWorkbook(bytes,all,baseline);
  res.setHeader('X-Inquiry-Added',String(result.added));
  res.setHeader('X-Inquiry-Existing',String(result.existingCount));
  res.setHeader('X-Inquiry-Conflicts',String(result.conflicts));
  if(action==='pc-merge'){
    if(!result.changed){res.statusCode=204;return res.end();}
    if(result.bytes.length>4000000)throw new CmsError('양식 크기 초과',413);
    res.setHeader('Content-Type',inquiryWorkbookType);
    return res.end(Buffer.from(result.bytes));
  }
  if(result.added||result.changed)throw new CmsError('저장 결과 불일치',409);
  const matches=result.verified.filter(r=>r.excelRevision!==r.revision);
  if(matches.length)await confirmReceipts(matches,'onedrive-pc');
  const now=new Date().toISOString();
  const summary={checked:now,verified:now,total:all.length,matched:result.verified.length,conflicts:result.conflicts};
  await writeJson(pcState,{...summary,rows:result.rows,fingerprint},version);
  return json(res,summary);
}
import {receiptStage,confirmReceipts,webRow,matchWebRows} from '../lib/inquiry-model.mjs';
import {mergeInquiryWorkbook} from '../lib/inquiry-xlsx.mjs';
import {createHash} from 'node:crypto';
import {CmsError,consumeLimit} from '../lib/cms-store.mjs';
import {sameOrigin,requireOwner,checkToken} from '../lib/cms-auth.mjs';
import {json,bodyJson,query,fail} from '../lib/cms-http.mjs';
import {createChallenge,verifyChallenge,normalizeInquiry,createInquiry,getInquiry,allInquiries,filterInquiries,updateInquiry,deleteInquiry,setSmsResult,purgeExpired,inquiriesCsv,inquiryCompleted} from '../lib/inquiry-model.mjs';
import {smsConfigured,notifyInquiry} from '../lib/inquiry-notify.mjs';
import {services,statuses} from '../public/assets/inquiry-schema.js';
import {oneDriveStatus,queueOneDriveSync} from '../lib/onedrive-sync.mjs';
import {exportInquiryWorkbook,readWorkbookBody,inquiryWorkbookName,inquiryWorkbookType} from '../lib/inquiry-export.mjs';

export default async function handler(req,res){
  try{
    const q=query(req),action=q.get('action')||'challenge';
    if(action.startsWith('pc-'))return await pcSync(req,res,action);
    if(req.method==='GET'&&action==='challenge')return json(res,{challenge:createChallenge()});
    if(req.method==='GET'&&action==='cleanup'){
      const token=String(req.headers.authorization||'').replace(/^Bearer /,''),secret=process.env.CRON_SECRET;
      if(!secret||!checkToken(token,createHash('sha256').update(secret).digest('hex')))throw new CmsError('인증이 필요합니다.',401);
      const removed=await purgeExpired();await queueOneDriveSync();return json(res,{removed});
    }
    if(req.method==='POST'&&action==='submit'){
      try{sameOrigin(req);}catch{throw new CmsError('상담 신청 화면을 다시 열어 제출해 주세요.',403);}
      const body=await bodyJson(req,32000);
      if(body.website)throw new CmsError('신청 내용을 확인해 주세요.');
      const id=verifyChallenge(body.challenge),fields=normalizeInquiry(body.values);
      const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
      await consumeLimit('inquiry-ip:'+ip,12,3600000);await consumeLimit('inquiry-total',150,86400000);
      const saved=await createInquiry(id,fields);
      if(saved.created){const status=await notifyInquiry();try{await setSmsResult(id,status);}catch{console.error('Inquiry notification status could not be recorded');}}
      await queueOneDriveSync();
      return json(res,{accepted:true,id:saved.record.id,createdAt:saved.record.createdAt},saved.created?201:200);
    }
    await requireOwner(req,res,req.method==='POST',{contentType:['export-xlsx','verify-xlsx'].includes(action)?'application/octet-stream':'application/json'});
    if(req.method==='POST'&&action==='verify-xlsx'){
      const bytes=await readWorkbookBody(req),all=await allInquiries();
      const {verified}=mergeInquiryWorkbook(bytes,all);
      return json(res,{matched:await confirmReceipts(verified,'file'),total:all.length});
    }
    if(req.method==='POST'&&action==='web-rows'){
      const all=await allInquiries();
      const rows=all.filter(r=>receiptStage(r)!=='완료').sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).slice(0,30);
      return json(res,{rows:rows.map(webRow)});
    }
    if(req.method==='POST'&&action==='verify-web'){
      const {text}=await bodyJson(req,1000000);
      if(typeof text!=='string')throw new CmsError('엑셀의 B~AE 열을 복사해 주세요.');
      const all=await allInquiries(),verified=matchWebRows(text,all);
      return json(res,{matched:await confirmReceipts(verified,'web'),total:all.length});
    }
    if(['GET','POST'].includes(req.method)&&action==='export-xlsx'){
      const source=req.method==='POST'?await readWorkbookBody(req):undefined;
      const result=exportInquiryWorkbook(await allInquiries(),source);
      res.statusCode=200;res.setHeader('Content-Type',inquiryWorkbookType);res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Content-Disposition',`attachment; filename="maenswer-consultation.xlsx"; filename*=UTF-8''${encodeURIComponent(inquiryWorkbookName)}`);res.setHeader('X-Inquiry-Added',String(result.added));
      return res.end(Buffer.from(result.bytes));
    }
    if(req.method==='GET'&&action==='status'){const oneDrive=await oneDriveStatus();const {value:pc}=await readJson(pcState).catch(()=>({value:null}));
    return json(res,{pc:pc?{checked:pc.checked,verified:pc.verified,total:pc.total,matched:pc.matched,conflicts:pc.conflicts}:null,smsConfigured:smsConfigured(),oneDriveConnected:oneDrive.connected,oneDrive,retention:'접수일로부터 1년'});}
    if(req.method==='GET'&&action==='detail')return json(res,{record:await getInquiry(q.get('id'))});
    if(req.method==='GET'&&(action==='list'||action==='export')){
      await purgeExpired();const all=await allInquiries(),filtered=filterInquiries(all,{service:q.get('service'),status:q.get('status'),search:q.get('search')});
      if(action==='export'){
        res.statusCode=200;res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Content-Disposition',`attachment; filename="maenswer-inquiries.csv"; filename*=UTF-8''${encodeURIComponent('맨써컴퍼니_상담접수.csv')}`);return res.end(inquiriesCsv(filtered));
      }
      const page=Math.max(1,Number(q.get('page'))||1),size=30;
      const items=filtered.slice((page-1)*size,page*size).map(r=>({stage:receiptStage(r),id:r.id,createdAt:r.createdAt,revision:r.revision,status:r.status,assignee:r.assignee,completed:inquiryCompleted(r),name:r.fields.name,phone:r.fields.phone,company:r.fields.company,service:r.fields.service,message:r.fields.message.slice(0,100)}));
      return json(res,{items,total:filtered.length,page,pages:Math.max(1,Math.ceil(filtered.length/size)),stages:Object.fromEntries(['신규','확인','완료'].map(s=>[s,all.filter(r=>receiptStage(r)===s).length])),counts:Object.fromEntries(statuses.map(s=>[s,all.filter(r=>r.status===s).length])),services,statuses});
    }
    if(req.method==='POST'&&(action==='save'||action==='delete')){
      const body=await bodyJson(req,32000);
      if(action==='save'){const record=await updateInquiry(body.id,body.revision,body.changes);await queueOneDriveSync();return json(res,{record});}
      const deleted=await deleteInquiry(body.id,body.revision);await queueOneDriveSync();return json(res,deleted);
    }
    throw new CmsError('지원하지 않는 요청입니다.',405);
  }catch(error){return fail(res,error);}
}
