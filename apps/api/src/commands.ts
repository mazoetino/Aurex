export const help=[
 'Built-in commands run on your AUREX server.',
 '/calc 45 * 12 — calculate with +, -, * or /',
 '/margin 80 100 — enter cost then selling price',
 '/note Call the supplier — save a note in this conversation',
 '/notes — show the latest 20 notes in this conversation',
 '/tasks — count your tasks by status'
].join('\n');

export function calculate(input:string):string|undefined{
 if(/^\/help$/i.test(input))return help;
 if(/^\/margin\b/i.test(input)){
  const amounts=input.match(/^\/margin\s+(\d{1,10}(?:\.\d{1,2})?)\s+(\d{1,10}(?:\.\d{1,2})?)$/i);
  if(!amounts||!Number(amounts[2]))return 'Use /margin COST PRICE with a positive selling price.';
  const cost=Math.round(Number(amounts[1])*100),price=Math.round(Number(amounts[2])*100);
  return 'Gross profit per unit '+((price-cost)/100).toFixed(2)+' · Gross margin '+((price-cost)*100/price).toFixed(2)+'%';
 }
 if(!/^\/calc\b/i.test(input))return;
 const match=input.match(/^\/calc\s+(-?\d{1,12}(?:\.\d{1,8})?)\s*([+*/-])\s*(-?\d{1,12}(?:\.\d{1,8})?)$/i);
 if(!match)return 'Use two numbers and one operator, for example /calc 45 * 12.';
 const a=Number(match[1]),b=Number(match[3]),op=match[2];
 if(op==='/'&&b===0)return 'Cannot divide by zero.';
 const value=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:a/b;
 if(Math.abs(value)>Number.MAX_SAFE_INTEGER)return 'Result exceeds supported precision.';
 return String(Number(value.toPrecision(15)));
}
