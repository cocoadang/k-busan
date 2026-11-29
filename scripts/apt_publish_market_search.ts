import { publishAptMarketSearchSnapshot } from '../src/housing/aptIndependentSearch';

publishAptMarketSearchSnapshot().then(report => console.log(report)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
