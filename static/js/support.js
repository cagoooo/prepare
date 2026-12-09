// 贊助入口：請我喝杯珍奶。先顯示說明，再由使用者自己決定要不要前往。
const fab = document.getElementById('support-fab');
const dialog = document.getElementById('support-dialog');
const closeBtn = document.getElementById('support-close');
const goLink = document.getElementById('support-go');

function track(name, source) {
    try {
        if (typeof window.gtag === 'function') window.gtag('event', name, { source });
    } catch { /* 沒有統計工具就略過 */ }
}

if (fab && dialog) {
    fab.addEventListener('click', () => {
        if (typeof dialog.showModal === 'function') {
            dialog.showModal();
        } else {
            dialog.setAttribute('open', '');
        }
        track('support_open', 'floating');
    });
    closeBtn?.addEventListener('click', () => dialog.close());
    // 點對話框外面的暗背景也能關閉
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
    });
    goLink?.addEventListener('click', () => {
        track('support_click', 'floating');
        dialog.close();
    });
}
