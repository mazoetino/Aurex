import {z} from 'zod';

const series={
 connectivity:{id:'IT.NET.USER.ZS',label:'Internet users (% of population)',action:'Compare order conversion from an online listing with a phone order option before expanding online spend.'},
 inflation:{id:'FP.CPI.TOTL.ZG',label:'Consumer inflation (annual %)',action:'Check current supplier quotes and compare margins against recent invoices before changing prices.'},
 growth:{id:'NY.GDP.MKTP.KD.ZG',label:'GDP growth (annual %)',action:'Compare local order volume across product categories before expanding inventory.'}
};
export const study=z.enum(['connectivity','inflation','growth']);
const observation=z.object({
 countryiso3code:z.literal('ZWE'),indicator:z.object({id:z.string()}),
 date:z.string().regex(/^\d{4}$/),value:z.number().finite().nullable()
});
function comparison(key:z.infer<typeof study>,samples:Map<number,number>,year:number,currentYear:number){
 const previous=samples.get(year-1);
 if(previous===undefined)return ['No annual comparison. Missing data for '+(year-1)+'.',series[key].action];
 // Compare the displayed rates so the reported difference is reproducible.
 const hundredths=(n:number)=>Math.round(Number(n.toFixed(2))*100);
 const change=hundredths(samples.get(year)!)-hundredths(previous);
 if(!Number.isSafeInteger(change))throw Error('Invalid difference');
 const trend=year-1+' to '+year+' · '+(change===0?'Unchanged at displayed precision':
  (change>0?'Up ':'Down ')+(Math.abs(change)/100).toFixed(2)+' percentage points');
 if(currentYear-year>2||change===0)return [trend,series[key].action];
 const check={
  inflation:change>0?
   'Request fresh quotes for five fast sellers. Compare landed cost per unit and margin with your last invoices.':
   'A falling inflation rate does not prove prices fell. Check unit costs on five repeat purchases before revising prices.',
  connectivity:change>0?
   'Test one product online and by phone for a week. Compare paid orders per enquiry and fulfilment cost by channel.':
   'Check for ordering friction. Offer a phone option for a week and count enquiries that convert to paid orders.',
  growth:change>0?
   'Test demand with preorders for one new category. Compare confirmed orders with the supplier minimum before buying stock.':
   'Review four weeks of sales by category. Compare units sold and stock on hand before placing the next order.'
 };
 return [trend,check[key]];
}
export async function research(key:z.infer<typeof study>,send:typeof fetch=fetch,now=new Date()){
 const spec=series[key];
 const url='https://api.worldbank.org/v2/country/ZWE/indicator/'+spec.id+'?format=json&per_page=12';
 const response=await send(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
 if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('application/json'))throw Error('Source unavailable');
 const reader=response.body.getReader();
 const chunks:Buffer[]=[];
 let length=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  length+=value.byteLength;
  if(length>64000){await reader.cancel();throw Error('Source too large')}
  chunks.push(Buffer.from(value));
 }
 const [,rows]=z.tuple([z.unknown(),z.array(observation).max(12)]).parse(JSON.parse(Buffer.concat(chunks).toString()));
 const samples=new Map<number,number>();
 for(const row of rows){
  const year=Number(row.date);
  if(row.indicator.id!==spec.id||year>now.getUTCFullYear()||year<1960)throw Error('Mismatched source');
  if(row.value===null)continue;
  if(key==='connectivity'&&(row.value<0||row.value>100))throw Error('Invalid percentage');
  if(samples.has(year)&&samples.get(year)!==row.value)throw Error('Contradictory values');
  samples.set(year,row.value);
 }
 const years=[...samples.keys()].sort((a,b)=>b-a);
 if(!years.length)throw Error('Missing evidence');
 const [trend,check]=comparison(key,samples,years[0],now.getUTCFullYear());
 const confidence=now.getUTCFullYear()-years[0]>2?'Low relevance to current conditions. Historical data only.':'Moderate relevance. National figures cannot establish local demand.';
 return ['Zimbabwe · '+spec.label,...years.slice(0,3).map(y=>y+' · '+samples.get(y)!.toFixed(2)+'%'),
  trend,confidence,'Suggested check · '+check,'Retrieved '+now.toISOString().slice(0,10)+' · World Bank',url].join('\n');
}
