export function stripDecorations(text: string): string {
  return text
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\[\/?[a-z ]+\]/gi, '')
    .replace(/\r/g, '');
}

export function lastUsefulLine(text: string): string | null {
  const lines = stripDecorations(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .filter((line) => !/^[\s━─\-\\|/>]+$/.test(line))
    .filter((line) => !line.startsWith('! '));
  const line = lines.reverse().find((entry) => /error|invalid|must|could not|unsupported|unavailable/i.test(entry)) ?? lines[0];
  if (!line) return null;
  const cleaned = line.replace(/^ERROR:\s*/i, '').slice(0, 280);
  return cleaned || null;
}

export function friendlyClipError(code: number | null, stderr: string): string {
  if (code === 1) {
    return 'No moments cleared the action bar — try a different section or a shorter minimum duration.';
  }
  if (code === 3) {
    return 'ffmpeg is missing on the worker, so clips cannot be rendered.';
  }
  const detail = lastUsefulLine(stderr);
  if (code === 2) {
    return detail || 'That video could not be clipped. Check the link and try again.';
  }
  return detail || 'Clipping stopped before it finished.';
}

export function friendlyDownloadError(stderr: string): string {
  const text = stripDecorations(stderr);
  if (/unsupported url|not a valid url|unable to extract|unable to download|http error \d|no suitable extractor|no video formats/i.test(text)) {
    return 'This link could not be read. Check the URL and try a regular video page.';
  }
  if (/playlist/i.test(text) && /no video|unsupported|please specify/i.test(text)) {
    return 'Paste a link to one video, not a playlist.';
  }
  if (/private video|sign in to|login required|requested content is not available/i.test(text)) {
    return 'That video is private or needs a login. ClipPilot only supports public links.';
  }
  if (/video unavailable|has been removed|this video is not available/i.test(text)) {
    return 'That video is unavailable.';
  }
  if (/live event|is live|premieres in/i.test(text)) {
    return 'Live videos are not supported. Paste a finished video.';
  }
  return lastUsefulLine(text) || 'The video could not be downloaded.';
}
