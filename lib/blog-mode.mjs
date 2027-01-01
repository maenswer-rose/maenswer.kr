// Temporary recovery mode requested by the owner on 2027-01-01.
// Serve only the already-published Git snapshot while Blob is suspended.
// Do not replace or initialize the private CMS store from this snapshot.
// Resume only after reconciling the latest CMS edits and owner approval.
export const blogSnapshotMode = process.env.CMS_BLOG_MODE !== 'live';
export const publishingPausedMessage = '홈페이지 준비 기간에는 블로그 발행과 편집을 잠시 쉽니다. 기존 글은 계속 열람할 수 있습니다.';
