import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { friendlyClipError, friendlyDownloadError, stripDecorations } from './text';

describe('stripDecorations', () => {
  it('removes ansi colour and rich tags', () => {
    assert.equal(stripDecorations('\u001b[31m[red]nope[/red]\u001b[0m'), 'nope');
  });
});

describe('friendlyClipError', () => {
  it('maps clip-anything exit codes', () => {
    assert.match(friendlyClipError(1, ''), /action bar/);
    assert.match(friendlyClipError(3, ''), /ffmpeg/);
    assert.match(friendlyClipError(2, 'ERROR: bad input file'), /bad input file/);
  });
});

describe('friendlyDownloadError', () => {
  it('turns garbage links into a clear message', () => {
    assert.match(friendlyDownloadError('ERROR: Unsupported URL: nope'), /could not be read/);
    assert.match(
      friendlyDownloadError('ERROR: not-a-video: Unable to download webpage: HTTP Error 404: Not Found'),
      /could not be read/,
    );
    assert.match(friendlyDownloadError('ERROR: Video unavailable'), /unavailable/);
  });
});
