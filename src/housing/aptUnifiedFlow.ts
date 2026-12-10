export type SurveyRow={name:string;values:(number|null)[]};
export type FlowSurvey={label:string;source:string;methodSource:string;provider:string;baseline:string;dates:string[];series:SurveyRow[];frequency:'month'|'quarter';note:string;key:string};
type SurveyAsset={version:3;surveys:FlowSurvey[]};
export const flowSurveyAsset='/apt-legacy-price-index-v3.json';

export const flowMonthLabel=(key:string)=>`${key.slice(0,4)}년 ${Number(key.slice(5))}월`;
export function flowSurveyLabel(survey:Pick<FlowSurvey,'frequency'>,key:string) {
  return survey.frequency==='quarter'?`${key.slice(0,4)}년 ${Math.ceil(Number(key.slice(5))/3)}분기`:flowMonthLabel(key);
}
// BIS/Seoul encode quarters using their first month, but a quarter should align to
// its last month on a timeline also containing end-of-month transaction windows.
export const surveyPeriodKey=(survey:Pick<FlowSurvey,'frequency'>,key:string)=>survey.frequency==='quarter'
  ? key.slice(0,5)+String(Number(key.slice(5))+2).padStart(2,'0'):key;
export const surveyFocusIndex=(survey:FlowSurvey,key:string)=>survey.dates.findIndex(date=>surveyPeriodKey(survey,date)===key);

export function unpackFlowSurvey(raw:SurveyAsset) {
  const month=/^\d{4}-(0[1-9]|1[0-2])$/;
  if(raw.version!==3 || raw.surveys?.length!==3 || new Set(raw.surveys.map(s=>s.key)).size!==3 || raw.surveys.some(s=>
    !['month','quarter'].includes(s.frequency) || s.dates.length<2 || s.dates[0]!==s.baseline ||
    s.dates.some((d,i)=>!month.test(d) || (!!i&&d<=s.dates[i-1]) || (s.frequency==='quarter'&&![1,4,7,10].includes(Number(d.slice(5))))) ||
    !s.series.length || s.series.some(r=>r.values.length!==s.dates.length || r.values[0]!==100 ||
      r.values.some(n=>n!==null&&(!Number.isFinite(n)||n<=0))))) throw Error('APT_UNIFIED_SURVEY_INVALID');
  return raw.surveys;
}

export function unifiedFlowPeriods(modern:readonly {label:string}[],surveys:FlowSurvey[]) {
  const periods=new Map<string,{key:string;modernIndex:number|null}>();
  for(const survey of surveys) for(const date of survey.dates){
    const key=surveyPeriodKey(survey,date);
    periods.set(key,{key,modernIndex:null});
  }
  modern.forEach(({label},i)=>periods.set(label,{key:label,modernIndex:i}));
  return [...periods.values()].sort((a,b)=>a.key.localeCompare(b.key));
}

export const surveyBands=[
  {id:'below',max:90,color:'#bfdbfe',label:'90 미만'},
  {id:'90',max:100,color:'#60a5fa',label:'90~100 미만'},
  {id:'100',max:110,color:'#a7f3d0',label:'100~110 미만'},
  {id:'110',max:150,color:'#fdba74',label:'110~150 미만'},
  {id:'150',max:200,color:'#fda4af',label:'150~200 미만'},
  {id:'200',max:Infinity,color:'#d8b4fe',label:'200 이상'},
] as const;
export function surveyBand(value:number|null) {
  return value===null?{id:'missing',color:'#e2e8f0',label:'자료 없음'}:surveyBands.find(b=>value<b.max)!;
}

export type HistoricalMapIndex={name:string;value:number;survey:FlowSurvey};
export function historicalMapIndices(surveys:FlowSurvey[],key:string) {
  const regions:HistoricalMapIndex[]=[];
  const read=(survey:FlowSurvey|undefined,seriesName:string)=> {
    if(!survey) return null;
    const n=survey.series.find(s=>s.name===seriesName)?.values[surveyFocusIndex(survey,key)];
    return n==null?null:{value:n,survey};
  };
  const regional=surveys.find(s=>s.key==='reb-apartment');
  const seoul=surveys.find(s=>s.key==='seoul-apt-survey');
  for(const name of ['서울','경기','인천']) {
    // A shared REB cohort takes precedence when present; do not draw two Seoul
    // markers or treat the earlier citywide price survey as a REB observation.
    const point=read(regional,name)??(name==='서울'?read(seoul,'서울 전체'):null);
    if(point) regions.push({name,...point});
  }
  const nationwide=read(surveys.find(s=>s.key==='bis-all-dwellings'),'전국 전체 주택');
  return {regions,nationwide};
}
