/* 돈버는 1분꿀팁 — PWA 공용 스크립트
 * 1) 서비스 워커 등록 (/sw.js, scope: /)
 * 2) "📲 홈 화면에 앱으로 추가" 버튼 + 플랫폼별 설치 안내
 *    - Android Chrome / 데스크톱 Chrome·Edge: beforeinstallprompt 원클릭 설치
 *    - iOS Safari: 공유 버튼 → '홈 화면에 추가' 안내 시트
 *    - 이미 standalone(앱) 모드면 숨김
 */
(function () {
  'use strict';

  /* ── 1) 서비스 워커 등록 ── */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      try {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
      } catch (e) {}
    });
  }

  /* ── 2) 설치 안내 배너 ── */
  var standalone = false;
  try {
    standalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.navigator.standalone === true;
  } catch (e) {}
  if (standalone) return; // 이미 앱 모드면 아무것도 표시하지 않음

  var DISMISS_KEY = 'pwa-install-dismissed';
  try {
    if (window.sessionStorage && sessionStorage.getItem(DISMISS_KEY) === '1') return;
  } catch (e) {}

  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  var isAndroid = /android/i.test(ua);

  var deferredPrompt = null;
  var banner = null;
  var bannerSub = null;
  var sheet = null;
  var lastFocus = null;

  function subText() {
    if (deferredPrompt) return '탭 한 번으로 설치 창이 열려요';
    if (isIOS) return "하단 공유 버튼 → '홈 화면에 추가'";
    if (isAndroid) return "메뉴 ⋮ → '앱 설치' 또는 '홈 화면에 추가'";
    return "브라우저 메뉴 → '앱 설치' / '홈 화면에 추가'";
  }

  function updateSub() {
    if (bannerSub) bannerSub.textContent = subText();
  }

  function hideBanner(remember) {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
    if (remember) {
      try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
    }
  }


  function stepsHtml() {
    if (isIOS) {
      return '' +
        '<li><b>Safari 하단의 공유 버튼</b> <span class="pwa-share" aria-hidden="true">↑</span>을 누르세요.<br><small style="font-size:12px;color:#8B95A1">(iPad는 오른쪽 위 공유 버튼)</small></li>' +
        '<li>목록에서 <b>‘홈 화면에 추가’</b>를 선택하세요.</li>' +
        '<li>오른쪽 위 <b>‘추가’</b>를 누르면 끝! 홈 화면에 <b>1분꿀팁 도구함</b> 아이콘이 생겨요.</li>';
    }
    if (isAndroid) {
      return '' +
        '<li>Chrome 오른쪽 위 <b>⋮ 메뉴</b>를 누르세요.</li>' +
        '<li><b>‘앱 설치’</b> 또는 <b>‘홈 화면에 추가’</b>를 선택하세요.</li>' +
        '<li><b>‘설치’</b>를 누르면 끝! 홈 화면에 <b>1분꿀팁 도구함</b> 아이콘이 생겨요.</li>';
    }
    return '' +
      '<li>주소창 오른쪽의 <b>설치 아이콘</b>(모니터↓ 모양)을 누르거나, 브라우저 <b>메뉴 ⋮</b>를 여세요.</li>' +
      '<li><b>‘앱 설치’</b> 또는 <b>‘홈 화면에 추가’</b>를 선택하세요.</li>' +
      '<li><b>‘설치’</b>를 누르면 끝! 앱처럼 창이 열려요.</li>';
  }

  function closeSheet() {
    document.removeEventListener('keydown', onKeydown);
    if (!sheet) return;
    var back = sheet;
    sheet = null;
    back.classList.remove('is-open');
    setTimeout(function () {
      if (back.parentNode) back.parentNode.removeChild(back);
    }, 180);
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus(); } catch (e) {}
    }
  }

  function openSheet() {
    if (sheet) return;
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'pwa-sheet-back';
    back.setAttribute('role', 'presentation');
    back.innerHTML = '' +
      '<div class="pwa-sheet" role="dialog" aria-modal="true" aria-labelledby="pwa-sheet-title">' +
        '<div class="pwa-sheet-emoji" aria-hidden="true">📲</div>' +
        '<h3 id="pwa-sheet-title">홈 화면에 앱으로 추가</h3>' +
        '<p class="pwa-sheet-lead">주소창 없이 앱처럼 열리고, 한 번 열어두면 인터넷이 없어도 기본 화면이 바로 열려요.</p>' +
        '<ol class="pwa-sheet-steps">' + stepsHtml() + '</ol>' +
        '<button type="button" class="pwa-sheet-ok">확인</button>' +
      '</div>';
    document.body.appendChild(back);
    sheet = back;

    var ok = back.querySelector('.pwa-sheet-ok');
    ok.addEventListener('click', closeSheet);
    back.addEventListener('click', function (e) {
      if (e.target === back) closeSheet();
    });
    document.addEventListener('keydown', onKeydown);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (sheet === back) back.classList.add('is-open');
      });
    });
    // 접근성: 모달이 열리면 확인 버튼으로 포커스
    setTimeout(function () {
      try { ok.focus({ preventScroll: true }); } catch (e) {}
    }, 60);
  }

  function onKeydown(e) {
    if (e.key === 'Escape' || e.key === 'Esc') {
      document.removeEventListener('keydown', onKeydown);
      closeSheet();
    }
  }

  function onMainClick() {
    if (deferredPrompt) {
      var ev = deferredPrompt;
      deferredPrompt = null;
      try {
        ev.prompt();
        if (ev.userChoice && typeof ev.userChoice.then === 'function') {
          ev.userChoice.then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
              hideBanner(true);
            } else {
              updateSub();
            }
          }).catch(function () {});
        }
        return;
      } catch (e) {
        // 프롬프트를 못 쓰면 안내 시트로 대체
        openSheet();
        return;
      }
    }
    openSheet();
  }

  function buildBanner() {
    var el = document.createElement('section');
    el.className = 'pwa-install';
    el.id = 'pwa-install';
    el.setAttribute('aria-label', '홈 화면에 앱으로 추가');
    el.innerHTML = '' +
      '<button type="button" class="pwa-install-main" id="pwa-install-main">' +
        '<span class="pwa-install-ico" aria-hidden="true">📲</span>' +
        '<span class="pwa-install-copy">' +
          '<strong>홈 화면에 앱으로 추가</strong>' +
          '<small id="pwa-install-sub"></small>' +
        '</span>' +
        '<span class="pwa-install-cta" aria-hidden="true">추가</span>' +
      '</button>' +
      '<button type="button" class="pwa-install-close" id="pwa-install-close" aria-label="안내 닫기">✕</button>';

    el.querySelector('.pwa-install-main').addEventListener('click', onMainClick);
    el.querySelector('.pwa-install-close').addEventListener('click', function () {
      hideBanner(true);
    });
    bannerSub = el.querySelector('#pwa-install-sub');
    bannerSub.textContent = subText();
    return el;
  }

  function placeBanner() {
    if (banner) return;
    banner = buildBanner();
    var path = location.pathname;
    if (path === '/' || path === '/index.html') {
      // 허브: 히어로 바로 아래, 도구 카드 위
      var hero = document.querySelector('header.hero');
      if (hero && hero.parentNode) {
        hero.parentNode.insertBefore(banner, hero.nextSibling);
        return;
      }
    }
    // 각 도구 페이지: 본문 맨 아래
    document.body.appendChild(banner);
    updateSub();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', placeBanner);
  } else {
    placeBanner();
  }

  // Android Chrome / 데스크톱 Chrome·Edge: 설치 프롬프트를 잡아둔다
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    updateSub();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    hideBanner(true);
  });

  // 앱 모드로 전환되면 배너 숨김
  try {
    var mq = window.matchMedia('(display-mode: standalone)');
    var onChange = function (ev) { if (ev.matches) hideBanner(false); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}
})();
