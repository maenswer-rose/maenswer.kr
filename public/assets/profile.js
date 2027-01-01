(() => {
  const viewer = document.querySelector('#profile-viewer');
  if (!viewer?.showModal) return;
  const image = viewer.querySelector('img');
  const [close, previous, next] = viewer.querySelectorAll('button');
  const counter = viewer.querySelector('output');
  const titles = [
    '표지', '대표 인사말', '창업 이야기', '회사 개요', '브랜드 철학',
    '주요 실적', '연혁', '사업 영역', '맨써드림스페이스 소개', '맨써드림스페이스 공간',
    '이용 고객과 후기', '맨써스쿨', '교육 실적', '강의와 멘토링', '플라워몰',
    '대표 소개', '출간과 미디어', '수상과 인증', '온라인 채널', '문의처'
  ];
  let page = 1;
  function show(number) {
    if (number < 1 || number > titles.length) return;
    page = number;
    image.alt = titles[page - 1];
    image.src = '/assets/profile-2027/' + String(page).padStart(2, '0') + '.jpg';
    counter.textContent = page + ' / ' + titles.length;
    const focused = document.activeElement;
    previous.disabled = page === 1;
    next.disabled = page === titles.length;
    if (focused === next && next.disabled) previous.focus();
    if (focused === previous && previous.disabled) next.focus();
  }
  document.querySelector('#company-profile a').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(1);
    viewer.showModal();
  });
  close.onclick = () => viewer.close();
  for (const button of [previous, next]) {
    button.onclick = () => show(page + Number(button.dataset.step));
  }
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(page - 1);
    if (event.key === 'ArrowRight') show(page + 1);
  });
  let start;
  image.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  });
  image.addEventListener('touchend', event => {
    if (!start || window.visualViewport?.scale > 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(40, Math.abs(end.clientY - start.clientY))) {
      show(page + Math.sign(-dx));
    }
  });
})();
