import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseClipProgress, parseDownloadPercent } from './progress';

describe('parseDownloadPercent', () => {
  it('reads the latest yt-dlp percent', () => {
    const chunk = '[download]  10.5% of 10MiB\n[download]  42.0% of 10MiB';
    assert.equal(parseDownloadPercent(chunk), 42);
  });
});

describe('parseClipProgress', () => {
  it('moves forward as later stages appear', () => {
    const early = parseClipProgress('audio  10/100 s');
    const later = parseClipProgress('render 2/4 clips');
    assert.ok(early != null && later != null && later > early);
  });
});
