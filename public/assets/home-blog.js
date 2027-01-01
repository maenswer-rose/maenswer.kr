(() => {
  const data = window.MAENSWER_BLOG;
  const grid = document.getElementById('blog-grid');
  if(!grid)return;
  if(!data?.categories||!data?.posts){grid.textContent='블로그 글을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.';return;}
  const byCategory = new Map(data.categories.map(category => [category.id, category]));
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function showCategory(categoryId) {
    document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === categoryId)));
    const posts = data.posts.filter(post => categoryId === 'all' || post.category === categoryId);
    const label = categoryId === 'all' ? '전체' : byCategory.get(categoryId).label;
    document.getElementById('blog-count').textContent = `${label} ${posts.length}편 · 최근 ${Math.min(posts.length,6)}편 보기`;
    grid.innerHTML = posts.slice(0,6).map(post => {
      const category = byCategory.get(post.category);
      const image = post.thumbnail || post.images?.find(item => item.placement === 'hero');
      const media = image ? `<img src="${escape(image.src)}" width="${image.width}" height="${image.height}" alt="${escape(image.alt)}" loading="lazy" decoding="async"${image.fit==='contain'?' style="object-fit:contain;background:#f1f3e9"':''}>` : `<svg viewBox="${escape(category.crop)}" aria-hidden="true"><image href="/assets/maenswer-reference.webp" width="1024" height="1536"/></svg>`;
      const visual = image ? `<div class="blog-thumb"><a href="/blog/${encodeURIComponent(post.slug)}/" aria-label="${escape(post.title)} 읽기">${media}</a></div>` : media;
      return `<article class="blog-card">${visual}<div class="blog-card-content"><div class="blog-meta"><span>${escape(category.label)}</span></div><h3><a href="/blog/${encodeURIComponent(post.slug)}/">${escape(post.title)}</a></h3></div></article>`;
    }).join('') || '<p class="empty-results">이 분야에 공개된 글이 아직 없습니다.</p>';
  }
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => showCategory(button.dataset.filter)));
  showCategory('all');
})();
