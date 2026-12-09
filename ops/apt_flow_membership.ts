/** Assign independently verified complexes using the app's existing living-area boundaries. */
import {readFileSync} from 'node:fs';
import {aptLivingAssignment,aptLivingCenters,type AptTierComplex} from '../src/housing/aptLivingPriceMap';
type Input=AptTierComplex & {comparisonId:string};
const {official,eligible,fixed} = JSON.parse(readFileSync(0,'utf8')) as {official:AptTierComplex[];eligible:Input[];fixed:Record<string,string>};
const centers=aptLivingCenters(official);
process.stdout.write(JSON.stringify(Object.fromEntries(eligible.flatMap(c=>{
 const area=fixed[c.comparisonId] ?? aptLivingAssignment(c,centers);
 return area?[[c.comparisonId,area]]:[];
}))));
