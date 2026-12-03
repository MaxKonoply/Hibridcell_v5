export interface EconomicSettings {count:number;premium:number;maintenance:number;failureRate:number;detectable:number;avoidable:number;emergency:number;planned:number;downtime:number;years:number;discount:number;falseCallsPerModuleYear:number;inspection:number;}
export const DEFAULT_ECONOMICS:EconomicSettings={count:100,premium:12000,maintenance:400,failureRate:4,detectable:70,avoidable:65,emergency:180000,planned:60000,downtime:40000,years:10,discount:10,falseCallsPerModuleYear:.02,inspection:5000};
export function economics(s:EconomicSettings) {
 const delta=s.emergency+s.downtime-s.planned,success=s.detectable/100*s.avoidable/100;
 const annualGross=s.count*s.failureRate/100*success*delta;
 const annualOpex=s.count*(s.maintenance+s.falseCallsPerModuleYear*s.inspection);
 const annualNet=annualGross-annualOpex,capex=s.count*s.premium;
 let npv=-capex,pv=0,discountedPayback:number|null=null;
 const timeline=[{year:0,value:-capex}];
 for(let year=1;year<=s.years;year++){const flow=annualNet/(1+s.discount/100)**year;npv+=flow;pv+=1/(1+s.discount/100)**year;timeline.push({year,value:npv});if(discountedPayback===null&&npv>=0)discountedPayback=year;}
 const threshold=success*delta>0?(s.premium/pv+s.maintenance+s.falseCallsPerModuleYear*s.inspection)/(success*delta)*100:Infinity;
 const standardAnnual=s.count*s.failureRate/100*(s.emergency+s.downtime);
 return {capex,annualGross,annualOpex,annualNet,npv,threshold,timeline,discountedPayback,simplePayback:annualNet>0?capex/annualNet:Infinity,standardTotal:standardAnnual*pv,hybridTotal:capex+(standardAnnual-annualNet)*pv};
}
