// Automated series only. Manual editing remains available every day.
const known = {
  2026: '01-01 02-16 02-17 02-18 03-01 03-02 05-01 05-05 05-24 05-25 06-03 06-06 07-17 08-15 08-17 09-24 09-25 09-26 10-03 10-05 10-09 12-25',
  2027: '01-01 02-06 02-07 02-08 02-09 03-01 05-01 05-03 05-05 05-13 06-06 07-17 07-19 08-15 08-16 09-14 09-15 09-16 10-03 10-04 10-09 10-11 12-25 12-27'
};
export async function seriesDay(now=new Date(),request=fetch){
  const local=new Date(now.getTime()+9*3600000);
  const day=local.toISOString().slice(0,10),year=day.slice(0,4);
  if([0,6].includes(local.getUTCDay()) || known[year]?.split(' ').includes(day.slice(5)))return false;
  try{
    const response=await request('https://holidays.hyunbin.page/'+year+'.json',{signal:AbortSignal.timeout(4000)});
    if(!response.ok)throw Error();
    const calendar=await response.json();
    if(!calendar[year+'-01-01']||!calendar[year+'-12-25'])throw Error();
    return !Object.hasOwn(calendar,day);
  }catch{
    // Cached annual calendar during outages. The scheduler also checks temporary holidays.
    if(known[year])return true;
    return null;
  }
}
