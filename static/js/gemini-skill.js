// 教師備課技能包（#150）Gemini 官方一鍵分享連結與互動提示模組
// 獨立於教案產生器與 Word 匯出邏輯之外，僅處理分享連結白名單、複製與操作提示。
export const GEMINI_SKILL_SHARE_URL = 'https://gemini.google.com/customize/skills/d/1Thcg9oDOAMZp59oLLB5-q8fKVDT5A5Lj?usp=sharing';
export const GEMINI_SKILL_GUIDE_URL = 'https://cagoooo.github.io/prepare-skills/';

const ALLOWED_SKILL_PREFIX = 'https://gemini.google.com/customize/skills/';

export function safeSkillUrl(url) {
    return typeof url === 'string' && url.startsWith(ALLOWED_SKILL_PREFIX)
        ? url
        : GEMINI_SKILL_SHARE_URL;
}

async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } finally {
        ta.remove();
    }
    if (!ok) throw new Error('copy-failed');
}

function showSkillToast(title, bodyHtml) {
    let toast = document.getElementById('skill-share-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'skill-share-toast';
        toast.className = 'skill-share-toast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
    }
    toast.innerHTML = `
        <div class="skill-share-toast-body">
            <strong>${title}</strong>
            <span>${bodyHtml}</span>
        </div>
        <button type="button" class="skill-share-toast-close" aria-label="關閉提示">✕</button>
    `;
    toast.querySelector('.skill-share-toast-close')?.addEventListener('click', () => toast.remove());
    clearTimeout(toast.dismissTimer);
    toast.dismissTimer = setTimeout(() => toast.remove(), 11000);
}

function initGeminiSkillLinks() {
    const shareUrl = safeSkillUrl(GEMINI_SKILL_SHARE_URL);

    document.querySelectorAll('a[data-skill-share]').forEach((link) => {
        link.setAttribute('href', shareUrl);
        link.addEventListener('click', () => {
            showSkillToast(
                '已開啟 Gemini 技能分享頁！',
                '① 確認右上角 Google 帳號 → ② 按「加入／複製到我的技能」→ ③ 開新對話（勿開 Canvas）打 <code>@</code> 呼叫即可繼續備課！'
            );
        });
    });

    document.querySelectorAll('[data-copy-skill-link]').forEach((btn) => {
        const originalText = btn.textContent;
        btn.addEventListener('click', async () => {
            try {
                await copyToClipboard(shareUrl);
                btn.textContent = '✅ 已複製連結';
                showSkillToast(
                    '已複製 Gemini 技能分享連結！',
                    '可貼到學校帳號分頁開啟，或直接轉傳給同事 10 秒一鍵加入。'
                );
                clearTimeout(btn.resetTimer);
                btn.resetTimer = setTimeout(() => {
                    btn.textContent = originalText;
                }, 2400);
            } catch {
                showSkillToast(
                    '請手動複製以下分享連結',
                    `<a href="${shareUrl}" target="_blank" rel="noopener noreferrer">${shareUrl}</a>`
                );
            }
        });
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGeminiSkillLinks);
} else {
    initGeminiSkillLinks();
}
