import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/uwb-diagnostics.html',import.meta.url),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];new vm.Script(script);
const inspectUwb=vm.runInThisContext(script.split('const $=id=>')[0]+';inspectUwb');
const a=inspectUwb("nearbyd #me,MeasEngMetricsCalculator::checkCirMetrics: AOA CycleIdx 1497 RangeMsmt 3.27164 machAbsTime ...\nnearbyd #sp,[Solution Provider] r1 range: 3.272 m\nnearbyd #me,MeasEngMetricsCalculator::checkCirMetrics: RangeMsmt -0.5 CIRSamples: <redacted> deviceID: PRIVATE-ID\nunrelated RangeMsmt 45\nnearbyd irrelevant RangeMsmt 99"),b=inspectUwb('nearbyd #me,MeasEngMetricsCalculator::checkCirMetrics: CIR: <private>'),c=inspectUwb('no data');
assert.equal(a.samples.length,3);assert.equal(a.summary.driverCount,2);assert.equal(a.samples[0].distanceMeters,3.27164);assert.equal(a.samples[2].distanceMeters,-.5);assert.equal(a.possibleFieldNames[0],'CIRSamples');assert.ok(!JSON.stringify(a).includes('PRIVATE-ID'));assert.equal(a.rawCoherentRF,false);assert.equal(b.status,'metrics-without-readable-range');assert.equal(c.status,'no-driver-range-established');assert.equal(a.anatomicalImaging,false);assert.throws(()=>inspectUwb(null));console.log('PASS UWB log parsing and abstention (11 assertions)');
