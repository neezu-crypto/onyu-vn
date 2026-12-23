/* 부트스트랩 — DOM 참조 연결 + 타이틀 화면 버튼 배선. */

// 초기 진입 때 모든 스탠딩·배경(약 77MB)을 한꺼번에 요청하면 타이틀 화면도
// 늦어지고 모바일에서는 불필요한 데이터 사용량이 커진다. 타이틀 표지가 준비된
// 직후 첫 챕터(CH01)에 필요한 파일만 먼저 캐시에 데워두고, 이후 챕터는 진입
// 시점에 필요한 파일만 같은 방식으로 지연 로드한다.
var onyuPreloadedSprites = [];
var onyuPreloadedSpriteNames = {};
var onyuPreloadAssetPromises = {};

// Image 객체를 만든 뒤 로드가 끝날 때까지 기다릴 수 있는 공용 프리로드 헬퍼.
// 같은 파일을 여러 경로(타이틀 부팅·챕터 진입·새 게임 버튼)에서 요청해도
// 네트워크 요청과 대기 Promise를 하나만 공유한다. 존재하지 않는 선택 CG처럼
// 폴백 가능한 파일은 오류여도 settled 상태로 처리하고, 새 게임처럼 필수 에셋을
// 엄격히 확인하는 호출만 아래 결과의 ok 값을 검사한다.
function onyuPreloadAsset(src, collection) {
  if (!src) return Promise.resolve({ ok: false, src: src });
  if (onyuPreloadAssetPromises[src]) return onyuPreloadAssetPromises[src];
  var img = new Image();
  var promise = new Promise(function (resolve) {
    var settled = false;
    function settle(ok) {
      if (settled) return;
      settled = true;
      resolve({ ok: ok, src: src });
    }
    img.onload = function () { settle(true); };
    img.onerror = function () { settle(false); };
  });
  onyuPreloadAssetPromises[src] = promise;
  collection.push(img); // 로드 중 GC로 취소되지 않도록 참조를 유지
  img.src = src;
  return promise;
}

function onyuPreloadSpriteFile(name) {
  if (!name) return Promise.resolve({ ok: false, src: name });
  var src = 'assets/standing/' + name + '.webp';
  if (onyuPreloadedSpriteNames[name]) return onyuPreloadAssetPromises[src] || Promise.resolve({ ok: true, src: src });
  onyuPreloadedSpriteNames[name] = true;
  return onyuPreloadAsset(src, onyuPreloadedSprites);
}
function onyuPreloadSpriteSet(prefix) {
  if (!prefix) return Promise.resolve([]);
  var pending = [];
  for (var n = 1; n <= 6; n++) pending.push(onyuPreloadSpriteFile(prefix + n));
  return Promise.all(pending);
}

var onyuPreloadedBackgrounds = [];
var onyuPreloadedBackgroundNames = {};
function onyuPreloadBackgroundFile(name) {
  if (!name) return Promise.resolve({ ok: false, src: name });
  var src = 'assets/backgrounds/' + name + '.webp';
  if (onyuPreloadedBackgroundNames[name]) return onyuPreloadAssetPromises[src] || Promise.resolve({ ok: true, src: src });
  onyuPreloadedBackgroundNames[name] = true;
  return onyuPreloadAsset(src, onyuPreloadedBackgrounds);
}
var onyuPreloadedCgs = [];
var onyuPreloadedCgNames = {};

function onyuPreloadCgFile(file) {
  if (!file) return Promise.resolve({ ok: false, src: file });
  var src = 'assets/cg/' + file;
  if (onyuPreloadedCgNames[file]) return onyuPreloadAssetPromises[src] || Promise.resolve({ ok: true, src: src });
  onyuPreloadedCgNames[file] = true;
  return onyuPreloadAsset(src, onyuPreloadedCgs);
}

var onyuBgVariantAvailable = {};
function onyuProbeBackgroundVariant(base, season) {
  var variantKey = base + '-' + season;
  if (variantKey in onyuBgVariantAvailable) return;
  onyuBgVariantAvailable[variantKey] = false;
  var probe = new Image();
  probe.onload = function () {
    onyuBgVariantAvailable[variantKey] = true;
    // 변형 로드가 챕터 진입 뒤 끝나는 경우에도 현재 화면을 즉시 교체한다.
    if (window.onyuCurrentBg === base && typeof onyuApplyBackground === 'function') {
      onyuApplyBackground();
    }
  };
  probe.onerror = function () { onyuBgVariantAvailable[variantKey] = false; };
  probe.src = 'assets/backgrounds/' + variantKey + '.webp';
}

// 스탠딩 파일명 접두사(assets/standing/{prefix}1.png)가 실제로 존재하는지 필요한
// 챕터에서 probe해서 onyuSpriteVariantAvailable에 캐시해두는 공용 헬퍼 — 배경 계절변형과
// 같은 패턴. outfit-picker.js(사복 후원 픽커)와 아래 ONYU_SPRITE_CANDIDATES(후보
// 없이 이미지만 있으면 바로 쓰는 단일 세트, 예: CH27 졸업 가운)가 공유해서 쓴다.
var onyuSpriteVariantAvailable = {};
function onyuProbeSpritePrefix(prefix) {
  if (prefix in onyuSpriteVariantAvailable) return; // 이미 probe했으면 중복 요청 안 함
  onyuSpriteVariantAvailable[prefix] = false;
  var probe = new Image();
  probe.onload = function () {
    onyuSpriteVariantAvailable[prefix] = true;
    // 존재가 확인된 후보만 실제로 선택·사용할 때 전체 표정 세트를 데운다.
    onyuPreloadSpriteSet(prefix);
  };
  probe.src = 'assets/standing/' + prefix + '1.webp';
}

function onyuPreloadChapterAssets(chapterId, options) {
  options = options || {};
  var chapters = window.ONYU_CHAPTERS || [];
  var chapter = null;
  for (var i = 0; i < chapters.length; i++) {
    if (chapters[i].id === chapterId) { chapter = chapters[i]; break; }
  }
  if (!chapter) return Promise.resolve([]);
  var pending = [];

  var chosen = window.ONYU_STATE && window.ONYU_STATE.chosenOutfits
    ? window.ONYU_STATE.chosenOutfits[chapterId] : null;
  var candidate = ONYU_SPRITE_CANDIDATES[chapterId] && ONYU_SPRITE_CANDIDATES[chapterId][0];
  var prefix = chapter.spriteSet || chosen || candidate
    || ONYU_SEASON_SPRITE_PREFIX[chapter.season] || ONYU_SEASON_SPRITE_PREFIX.default;
  if (candidate && !chosen && !chapter.spriteSet) onyuProbeSpritePrefix(prefix);
  else pending.push(onyuPreloadSpriteSet(prefix));

  if (chapter.bg) {
    pending.push(onyuPreloadBackgroundFile(chapter.bg));
    (ONYU_BG_SEASON_VARIANTS[chapter.bg] || []).forEach(function (season) {
      onyuProbeBackgroundVariant(chapter.bg, season);
    });
  }
  // 의상 선택 챕터는 기본 chapter.cg 파일이 없고 무료/꾸민 의상별 CG만
  // 존재한다. 두 변형을 모두 미리 받아 두면 실제 선택 결과와 무관하게
  // CG 팝업이 즉시 뜨고, 존재하지 않는 기본 파일(cg-13.png 등)을
  // 프리로드하는 404 요청도 발생하지 않는다.
  var outfitCgVariants = window.ONYU_OUTFIT_CG_VARIANTS && window.ONYU_OUTFIT_CG_VARIANTS[chapterId];
  if (outfitCgVariants) {
    pending.push(onyuPreloadCgFile(outfitCgVariants.free));
    pending.push(onyuPreloadCgFile(outfitCgVariants.paid));
  } else if (chapter.cg) {
    pending.push(onyuPreloadCgFile(chapter.cg));
  }
  return Promise.all(pending).then(function (results) {
    var flatResults = [];
    results.forEach(function (result) {
      if (Array.isArray(result)) flatResults = flatResults.concat(result);
      else flatResults.push(result);
    });
    if (options.required && flatResults.some(function (result) { return !result || !result.ok; })) {
      throw new Error('필수 챕터 에셋 로드 실패: ' + chapterId);
    }
    return flatResults;
  });
}

var onyuChapterEntryBusy = false;
function onyuPrepareChapterEntry(chapterId, options) {
  options = options || {};
  if (onyuChapterEntryBusy) {
    if (typeof options.onSettled === 'function') options.onSettled(false);
    return Promise.resolve(false);
  }
  onyuChapterEntryBusy = true;
  var loading = document.getElementById('game-entry-loading');
  var loadingTitle = document.getElementById('game-entry-loading-title');
  function closeLoading() { if (loading) loading.hidden = true; }
  function fail(error) {
    closeLoading();
    console.error('챕터 진입 준비 실패:', error);
    if (typeof options.onFailure === 'function') options.onFailure(error);
    else alert('게임 장면을 준비하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    return false;
  }
  var access;
  if (options.skipAccess) {
    var consumeAuthorization = window.onyuConsumeGameStartAuthorization;
    var preauthorized = typeof consumeAuthorization === 'function' && consumeAuthorization();
    if (!preauthorized) {
      if (window.onyuNotifyFreeAccess) window.onyuNotifyFreeAccess();
      else alert('게임을 준비하고 있어요. 잠시 후 다시 시도해 주세요.');
    }
    access = Promise.resolve(preauthorized);
  } else if (typeof window.onyuEnsureGameAccess === 'function') {
    access = Promise.resolve(window.onyuEnsureGameAccess()).then(function (allowed) {
      if (!allowed) return false;
      var consumeAuthorization = window.onyuConsumeGameStartAuthorization;
      if (typeof consumeAuthorization === 'function' && !consumeAuthorization()) {
        if (window.onyuNotifyFreeAccess) window.onyuNotifyFreeAccess();
        else alert('게임을 준비하고 있어요. 잠시 후 다시 시도해 주세요.');
        return false;
      }
      return true;
    });
  } else {
    if (window.onyuNotifyFreeAccess) window.onyuNotifyFreeAccess();
    else alert('게임을 준비하고 있어요. 잠시 후 다시 시도해 주세요.');
    access = Promise.resolve(false);
  }
  return Promise.resolve(access).then(function (allowed) {
    if (!allowed) return false;
    var requestConsent = window.onyuRequestDonationPreparationConsent;
    var needsConsent = window.onyuAuthState && window.onyuAuthState.role === 'streamer';
    if (needsConsent && typeof requestConsent !== 'function') {
      window.alert('방송 후원 연동 필수 동의 화면을 열 수 없습니다. 새로고침한 뒤 다시 시도해 주세요.');
      return false;
    }
    return Promise.resolve(typeof requestConsent === 'function' ? requestConsent() : true).then(function (shouldStart) {
      if (!shouldStart) return false;
      if (typeof options.beforeLoad === 'function') options.beforeLoad();
      if (loadingTitle) loadingTitle.textContent = options.message || '게임 장면을 준비하고 있어요';
      if (loading) loading.hidden = false;
      var assets = options.preloadedAssets || onyuPreloadChapterAssets(chapterId, { required: true });
      return Promise.resolve(assets).then(function () {
        onyuRequestFullscreen();
        window.onyuGameSessionActive = true;
        window.onyuGameCompleted = false;
        if (options.telemetry && typeof window.onyuTelemetryTrack === 'function') {
          window.onyuTelemetryTrack(options.telemetry.name || 'game_started', options.telemetry.data || {});
        }
        onyuStartChapter(chapterId);
        if (typeof options.afterStart === 'function') options.afterStart();
        closeLoading();
        return true;
      });
    });
  }).catch(fail).then(function (started) {
    onyuChapterEntryBusy = false;
    if (!started && typeof options.onSettled === 'function') options.onSettled(false);
    return started;
  }, function (error) {
    onyuChapterEntryBusy = false;
    return fail(error);
  });
}
window.onyuPrepareChapterEntry = onyuPrepareChapterEntry;

function onyuResolveSpriteCandidate(chapterId) {
  var candidates = ONYU_SPRITE_CANDIDATES[chapterId];
  if (!candidates) return null;
  for (var i = 0; i < candidates.length; i++) {
    if (onyuSpriteVariantAvailable[candidates[i]]) return candidates[i];
  }
  return null;
}

document.addEventListener('DOMContentLoaded', function () {
  onyuBootLoadGallery();
  onyuBootLoadSettings();

  onyuEl.bg = document.getElementById('play-bg');
  onyuEl.backlogOverlay = document.getElementById('play-backlog');
  onyuEl.backlogList = document.getElementById('play-backlog-list');
  onyuEl.backlogClose = document.getElementById('play-backlog-close');
  onyuEl.chapterTag = document.getElementById('play-chapter-tag');
  onyuEl.spriteWrap = document.getElementById('play-sprite-wrap');
  onyuEl.spriteImg = document.getElementById('play-sprite-img');
  onyuEl.particleLayer = document.getElementById('play-particle-layer');
  onyuEl.speakerTag = document.getElementById('play-speaker-tag');
  onyuEl.dialogueLine = document.getElementById('play-dialogue-line');
  onyuEl.situation = document.getElementById('play-situation');
  onyuEl.choiceList = document.getElementById('play-choice-list');
  onyuEl.nameForm = document.getElementById('play-name-form');
  onyuEl.nameInput = document.getElementById('play-name-input');
  onyuEl.nameError = document.getElementById('play-name-error');
  onyuEl.dialogueBox = document.getElementById('dialogue-box');
  onyuEl.uiToggleBtn = document.getElementById('play-ui-toggle-btn');
  onyuEl.endingOverlay = document.getElementById('ending-overlay');
  onyuEl.endingKicker = document.getElementById('ending-kicker');
  onyuEl.endingTitle = document.getElementById('ending-title');
  onyuEl.cgViewerOverlay = document.getElementById('cg-viewer-overlay');
  onyuEl.cgViewerImg = document.getElementById('cg-viewer-img');
  onyuEl.cgViewerHint = document.getElementById('cg-viewer-hint');
  onyuEl.endingCreditsOverlay = document.getElementById('ending-credits-overlay');
  onyuEl.endingCreditsImg = document.getElementById('ending-credits-img');
  onyuEl.transitionCg = document.getElementById('screen-transition-cg');

  // CH27 완주 후 엔딩 화면의 "타이틀로 돌아가기" — state는 그대로 두고(새 게임을
  // 눌러야 리셋됨, 다른 타이틀 메뉴 이동과 동일 원칙) 화면만 전환한다. 시그니처
  // 오프닝은 페이지 전용 24시간 주기를 따르므로 직접 재생하지 않고 공통 게이트를
  // 호출한다.
  document.getElementById('ending-title-btn').addEventListener('click', function () {
    if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('return_to_title');
    onyuEl.endingOverlay.classList.remove('is-active');
    // 시그니처 오프닝을 띄우기 전에 플레이 화면을 먼저 숨기고 타이틀을
    // 하위 레이어에 준비한다. 기존에는 엔딩 오버레이를 300ms 뒤에 숨긴 다음
    // 오프닝을 시작해, 이전 플레이 화면의 CG가 오프닝 아래로 비칠 수 있었다.
    // 즉시 화면을 교체하므로 시그니처가 재생되는 처음부터 타이틀이 안전하게
    // 배경으로 깔린다.
    onyuEl.endingOverlay.hidden = true;
    onyuSwapScreen('title');
    onyuMaybeShowBootSplash(function () { onyuSwapScreen('title'); });
  });

  // 미연시 제작 신청 화면은 js/production-request.js가 맡는다(2026-11-26 캐시 결제).

  document.getElementById('ending-review-btn').addEventListener('click', function () {
    onyuEl.endingOverlay.classList.remove('is-active');
    onyuEl.endingOverlay.hidden = true;
    document.getElementById('review-text').value = '';
    document.getElementById('review-text').disabled = false;
    document.getElementById('review-save-btn').hidden = false;
    document.getElementById('review-save-btn').disabled = false;
    document.getElementById('review-save-btn').classList.remove('is-saved');
    document.getElementById('review-save-btn').textContent = '후기 저장';
    document.getElementById('review-status').textContent = '';
    window.onyuReviewRating = 0;
    document.querySelectorAll('.review-star').forEach(function (star) {
      star.textContent = '☆';
      star.classList.remove('active');
      star.setAttribute('aria-pressed', 'false');
    });
    document.getElementById('review-promote').checked = false;
    document.getElementById('review-promote-fields').hidden = true;
    var isVerifiedStreamer = window.onyuAuthState && window.onyuAuthState.role === 'streamer';
    document.getElementById('review-promote').closest('.review-promote-toggle').hidden = false; // 2026-12-01: 인증 스트리머도 홍보 선택(체크할 때만 공개)
    document.getElementById('review-promote-help').hidden = false;
    document.getElementById('review-promote-help').textContent = isVerifiedStreamer ? '체크하면 인증된 방송국 정보(닉네임·SOOP 아이디)가 후기와 함께 공개돼요. 따로 입력할 필요 없어요.' : '체크하고 저장하면 SOOP 검색으로 본인 방송국을 찾아 쪽지로 인증해요. 인증이 끝나면 후기에 방송국이 표시돼요.';
    onyuShowScreen('review');
  });

  document.querySelectorAll('.review-star').forEach(function (star) {
    star.addEventListener('click', function () {
      var rating = Number(star.dataset.rating);
      window.onyuReviewRating = rating;
      document.querySelectorAll('.review-star').forEach(function (item) {
        var active = Number(item.dataset.rating) <= rating;
        item.textContent = active ? '★' : '☆';
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(Number(item.dataset.rating) === rating));
      });
    });
  });
  document.getElementById('review-promote').addEventListener('change', function () {
    var streamer = window.onyuAuthState && window.onyuAuthState.role === 'streamer';
    document.getElementById('review-promote-fields').hidden = !this.checked || streamer; // 인증 스트리머는 입력 없이 서버가 채움
  });

  document.addEventListener('onyu-auth-changed', function (event) {
    var verifiedStreamer = event.detail && event.detail.role === 'streamer';
    var toggle = document.querySelector('.review-promote-toggle');
    var help = document.getElementById('review-promote-help');
    if (toggle) toggle.hidden = false;
    if (help) {
      // 인증 스트리머는 입력 없이 서버가 인증 정보로 방송국을 표시한다 → 안내 문구만 보여 준다.
      help.hidden = false;
      help.textContent = verifiedStreamer ? '체크하면 인증된 방송국 정보(닉네임·SOOP 아이디)가 후기와 함께 공개돼요. 따로 입력할 필요 없어요.' : '체크하고 저장하면 SOOP 검색으로 본인 방송국을 찾아 쪽지로 인증해요. 인증이 끝나면 후기에 방송국이 표시돼요.';
    }
  });

  // 후기 저장 성공 뒤 게임 제작 의뢰 안내(2026-11-27). [다음에]는 이번만 접고 기억하지 않는다. 서버 호출 없음.
  function onyuShowCommissionPrompt() {
    var box = document.getElementById('commission-prompt');
    var isStreamer = window.onyuAuthState && window.onyuAuthState.role === 'streamer';
    document.getElementById('commission-prompt-title').textContent = isStreamer ? '내 방송만의 게임도 만들어 볼까요?' : '좋아하는 스트리머에게 게임을 선물해 보세요';
    document.getElementById('commission-prompt-desc').textContent = isStreamer
      ? '신청은 무료, 시청자 모금으로 제작해요. 미연시·룰렛·벌칙용 게임 등 7개 장르.'
      : '신청은 무료, 시청자들과 통합 캐시로 함께 모금해요.';
    document.getElementById('commission-prompt-go').textContent = isStreamer ? '내 게임 신청하기' : '게임 신청하기';
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 2026-11-30: 후기 화면에 붙이지 않고, 저장 문구를 잠깐 보여 준 뒤 다음 단계 화면으로 넘긴다.
    setTimeout(function () {
      document.getElementById('commission-step-done').textContent = document.getElementById('review-status').textContent || '후기를 저장했어요. 고마워요!';
      onyuShowScreen('commission-step');
      document.getElementById('screen-commission-step').scrollTop = 0;
      if (!reduce) { box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in'); }
      if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('commission_prompt_shown');
    }, reduce ? 600 : 1200);
  }
  document.getElementById('commission-prompt-later').addEventListener('click', function () {
    if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('return_to_title');
    onyuSwapScreen('title');
    onyuMaybeShowBootSplash(function () { onyuSwapScreen('title'); });
  });
  document.getElementById('commission-prompt-go').addEventListener('click', function () {
    if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('commission_prompt_click');
  });

  document.getElementById('review-save-btn').addEventListener('click', async function () {
    var saveBtn = document.getElementById('review-save-btn');
    var reviewText = document.getElementById('review-text');
    var status = document.getElementById('review-status');
    var text = reviewText.value.trim();
    var rating = Number(window.onyuReviewRating || 0);
    var promote = document.getElementById('review-promote').checked;
    if (saveBtn.disabled) return;
    if (!text) {
      status.textContent = '후기 내용을 입력해 주세요.';
      reviewText.focus();
      return;
    }
    if (text.length > 1000) {
      status.textContent = '후기는 1,000자 이내로 작성해 주세요.';
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      status.textContent = '별점을 선택해 주세요.';
      document.getElementById('review-rating').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (window.ONYU_STATE.lastEndingId !== 'lover') {
      status.textContent = '연인 엔딩을 완료한 뒤 후기를 저장할 수 있어요.';
      return;
    }
    if (typeof window.onyuSubmitPlayerReview !== 'function') {
      status.textContent = '후기 저장을 준비 중이에요. 잠시 후 다시 시도해 주세요.';
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = '저장 중…';
    reviewText.disabled = true;
    status.textContent = '';
    try {
      var saved = await window.onyuSubmitPlayerReview({ endingId: 'lover', review: text, rating: rating, promoteBroadcast: promote });
      saveBtn.classList.add('is-saved');
      status.textContent = '후기가 저장됐어요.';
      if (saved && saved.promotePending && typeof window.onyuOpenStreamerModal === 'function') {
        // 2026-12-01: 직접 입력 대신 SOOP 검색 + 쪽지 인증. 인증이 끝나면 서버가 후기에 방송국을 반영한다.
        status.textContent = '후기가 저장됐어요. 스트리머 인증을 마치면 후기에 방송국이 표시돼요.';
        window.onyuOpenStreamerModal();
      }
      setTimeout(function () { saveBtn.hidden = true; }, 380);
      onyuShowCommissionPrompt();
    } catch (error) {
      saveBtn.disabled = false;
      saveBtn.textContent = '후기 저장';
      reviewText.disabled = false;
      status.textContent = error && error.message
        ? '후기를 저장하지 못했어요: ' + error.message
        : '후기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
      console.error('온이유 플레이 후기 저장 실패:', error);
    }
  });

  document.getElementById('review-title-btn').addEventListener('click', function () {
    if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('return_to_title');
    onyuSwapScreen('title');
    onyuMaybeShowBootSplash(function () { onyuSwapScreen('title'); });
  });

  // 대사창뿐 아니라 플레이 화면 빈 곳 아무 데나 클릭해도 진행되게(모바일 시청 편의).
  // 선택지·이름입력 중에는 onyuHandleDialogueClick 자체가 no-op이라 별도 예외 처리가 필요 없다.
  var playScreen = document.getElementById('screen-play');
  playScreen.addEventListener('click', onyuHandleDialogueClick);
  // Pointer Events는 마우스와 터치를 같은 경로로 전달하므로 관리자 전용 홀드
  // 진행을 두 입력 방식에서 동일하게 처리한다. pointerup은 화면 밖에서 손을
  // 떼는 경우도 놓치지 않도록 document 캡처 단계에서 받는다.
  playScreen.addEventListener('pointerdown', onyuHandleAdminHoldPointerDown, { passive: true });
  document.addEventListener('pointerup', onyuStopAdminHoldAdvance, true);
  document.addEventListener('pointercancel', onyuStopAdminHoldAdvance, true);
  window.addEventListener('blur', onyuStopAdminHoldAdvance);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onyuStopAdminHoldAdvance();
  });
  document.addEventListener('onyu-auth-changed', function () {
    if (!onyuIsAdminHoldEnabled()) onyuStopAdminHoldAdvance();
  });
  onyuEl.uiToggleBtn.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    onyuToggleUi();
  });
  document.addEventListener('keydown', function (e) {
    var activeScreen = document.querySelector('.screen.is-active');
    if (!activeScreen || activeScreen.dataset.screen !== 'play') return;
    var target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    if (onyuBacklogIsOpen()) {
      if (e.key === 'Escape' || e.key === 'l' || e.key === 'L') { e.preventDefault(); onyuCloseBacklog(); }
      return;
    }
    if ((e.key === 'l' || e.key === 'L') && !onyuUiHidden) {
      e.preventDefault();
      onyuOpenBacklog();
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      onyuToggleUi();
    } else if (e.key === 'Escape' && onyuUiHidden) {
      e.preventDefault();
      onyuShowUi();
    }
  });
  onyuEl.nameForm.addEventListener('submit', function (e) {
    e.preventDefault();
    onyuSubmitName();
  });

  // 표지 CG(기획서 CG #1)가 준비되면 자동으로 타이틀 배경을 그쪽으로 교체.
  // 세로형 스탠딩 컷(.title-figure)과 달리 가로형 풀신이라 화면 전체를 덮는
  // 별도 레이어(#title-cover-bg)로 깔고, 기존 스탠딩 컷은 숨긴다(css의
  // #screen-title.is-cg-cover 규칙 참고). 로드가 끝날 때까지(성공이든 404
  // 실패든) #title-loading 핑크 로딩화면이 전부 가리고 있어서, 스탠딩 컷이
  // 잠깐 보였다가 CG로 바뀌는 깜빡임이 없다 - 실패 시엔 로딩화면만 걷고
  // 기존처럼 스탠딩 일러스트 폴백을 그대로 노출.
  (function tryTitleCoverCg() {
    var coverBg = document.getElementById('title-cover-bg');
    var loading = document.getElementById('title-loading');
    var phraseEl = document.getElementById('title-loading-phrase');

    // 로딩 문구 로테이션(2026-09-15, 사용자 지시) - 10개를 무작위 순서로 돌며
    // 페이드 교차. CG 로드가 끝나면(성공/실패 모두) stopPhraseRotation으로 정리.
    var phrases = [
      '온이유 만나러 가는 중',
      '벚꽃 잎을 하나씩 세는 중',
      '교실 문 앞에서 숨 고르는 중',
      '우산 하나를 나눠 쓸 준비하는 중',
      '첫눈 오는 날을 기다리는 중',
      '편지지에 마음을 옮겨 적는 중',
      '이름을 불러볼 용기를 내는 중',
      '함께 걸을 하굣길을 그리는 중',
      '두근거림을 살짝 숨기는 중',
      '세 번째 계절을 준비하는 중',
    ];
    var phraseOrder = phrases.map(function (_, i) { return i; });
    for (var i = phraseOrder.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = phraseOrder[i]; phraseOrder[i] = phraseOrder[j]; phraseOrder[j] = tmp;
    }
    var phraseIdx = 0;
    var phraseTimer = null;
    function showNextPhrase() {
      phraseEl.classList.remove('is-visible');
      setTimeout(function () {
        phraseEl.textContent = phrases[phraseOrder[phraseIdx % phraseOrder.length]];
        phraseEl.classList.add('is-visible');
        phraseIdx++;
      }, 350);
    }
    showNextPhrase();
    phraseTimer = setInterval(showNextPhrase, 2200);
    function stopPhraseRotation() {
      if (phraseTimer) { clearInterval(phraseTimer); phraseTimer = null; }
    }

    var probe = new Image();
    probe.onload = function () {
      coverBg.src = 'assets/cg/cover.webp';
      coverBg.hidden = false;
      document.getElementById('screen-title').classList.add('is-cg-cover');
      loading.classList.add('is-hidden');
      stopPhraseRotation();
      // 표지 요청이 끝나는 즉시 첫 챕터의 배경·스탠딩·CG를 캐시에 데운다.
      // 사용자가 새 게임을 누를 때는 네트워크를 다시 기다리지 않는다.
      onyuPreloadChapterAssets('ch01');
    };
    probe.onerror = function () {
      loading.classList.add('is-hidden');
      stopPhraseRotation();
      // 표지 CG가 없는 배포본에서도 타이틀 폴백이 표시되는 즉시 CH01을 준비한다.
      onyuPreloadChapterAssets('ch01');
    };
    probe.src = 'assets/cg/cover.webp';
  })();

  var continueBtn = document.getElementById('title-continue');
  var autosave = onyuLoadAutosave();
  if (!autosave) {
    continueBtn.disabled = true;
    continueBtn.classList.add('is-disabled');
  }

  var newGameBtn = document.getElementById('title-new-game');
  var newGamePreparing = false;
  var newGameAccessChecking = false;
  function setNewGamePreparing(preparing) {
    newGamePreparing = !!preparing;
    newGameBtn.disabled = newGamePreparing;
    newGameBtn.classList.toggle('is-disabled', newGamePreparing);
    newGameBtn.setAttribute('aria-busy', newGamePreparing ? 'true' : 'false');
    newGameBtn.textContent = newGamePreparing ? '게임을 시작하는 중' : '새 게임';
  }
  function askSeriesLogin(authState) {
    var overlay = document.getElementById('onyu-series-login-overlay');
    var go = document.getElementById('onyu-series-login-go');
    var skip = document.getElementById('onyu-series-login-skip');
    if (!overlay || !go || !skip) return true;
    return new Promise(function (resolve) {
      function end(start) {
        overlay.hidden = true; go.onclick = null; skip.onclick = null;
        document.removeEventListener('keydown', onKeyDown);
        resolve(start);
      }
      function onKeyDown(event) { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) end(false); }
      go.onclick = function () {
        window.onyuOpenSoopSeriesLogin(function () {
          return window.onyuGetDonationIntegrationStatus().then(function (latest) {
            if (!latest || latest.status !== 'active') return;
            authState.playAsStreamer = true;
            if (typeof window.onyuRefreshDonationIntegrationControl === 'function') window.onyuRefreshDonationIntegrationControl();
            end(true);
          });
        });
      };
      skip.onclick = function () { authState.playAsStreamer = false; end(true); };
      overlay.hidden = false;
      document.addEventListener('keydown', onKeyDown);
      go.focus();
    });
  }
  function requestDonationPreparationConsent() {
    var authState = window.onyuAuthState || {};
    //  2026-12-02: 로그인·인증과 관계없이 모든 이용자에게 묻는다. 후원 연동(준비 동의+SOOP 연결)을 마치면
    //  스트리머로(꾸민 의상은 별풍선 후원으로), 하지 않으면 일반 이용자로 이번 게임을 시작한다.
    authState.playAsStreamer = false;
    if (!authState.user) return Promise.resolve(true);
    if (typeof window.onyuGetDonationIntegrationStatus !== 'function') {
      window.alert('방송 후원 연동 동의 상태를 확인할 수 없습니다. 동의 후에 게임을 시작할 수 있습니다.');
      return Promise.resolve(false);
    }
    return window.onyuGetDonationIntegrationStatus().then(function (status) {
      //  2026-12-02: 게임 시작 때 준비 동의와 SOOP 방송 연결을 한 번에 받는다. 연결(active)까지 됐으면 바로 시작.
      if (status.status === 'active') { authState.playAsStreamer = true; return true; }
      //  2026-12-23 SOOP 통합 로그인이 열려 있으면 로그인·인증·후원 연동을 한 번에 받는다(동의는 로그인 창에서).
      if (status.seriesAvailable === true) return askSeriesLogin(authState);
      //  SOOP 연결이 열리지 않은 동안(서버 스위치)은 묻지 않고 일반 이용자로 시작한다.
      if (status.sdkAvailable !== true) return true;
      var startAtConnect = status.status === 'preparing';
      var overlay = document.getElementById('onyu-donation-consent-overlay');
      var checkbox = document.getElementById('onyu-donation-consent-check');
      var accept = document.getElementById('onyu-donation-consent-accept');
      var decline = document.getElementById('onyu-donation-consent-decline');
      var errorEl = document.getElementById('onyu-donation-consent-error');
      if (!overlay || !checkbox || !accept || !decline || !errorEl) {
        window.alert('필수 동의 화면을 불러오지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
        return false;
      }
      return new Promise(function (resolve) {
        var settled = false;
        function finish(shouldStart) {
          if (settled) return;
          settled = true;
          overlay.hidden = true;
          checkbox.checked = false;
          accept.disabled = true;
          decline.disabled = false;
          errorEl.hidden = true;
          errorEl.textContent = '';
          accept.onclick = null;
          decline.onclick = null;
          checkbox.onchange = null;
          stopConnectWait();
          if (connectStep) connectStep.hidden = true;
          if (consentActions) consentActions.hidden = false;
          if (checkbox.parentElement) checkbox.parentElement.hidden = false;
          document.removeEventListener('keydown', onKeyDown);
          resolve(shouldStart);
        }
        var connectStep = document.getElementById('onyu-donation-connect-step');
        var consentActions = document.getElementById('onyu-donation-consent-actions');
        var connectGo = document.getElementById('onyu-donation-connect-go');
        var connectSkip = document.getElementById('onyu-donation-connect-skip');
        var connectStatus = document.getElementById('onyu-donation-connect-status');
        var connectTimer = null;
        var connectChannel = null;
        function stopConnectWait() {
          if (connectTimer) { clearInterval(connectTimer); connectTimer = null; }
          if (connectChannel) { try { connectChannel.close(); } catch (_) { /* 무시 */ } connectChannel = null; }
        }
        function checkConnected() {
          return window.onyuGetDonationIntegrationStatus().then(function (latest) {
            if (latest && latest.status === 'active') {
              (window.onyuAuthState || {}).playAsStreamer = true;
              if (typeof window.onyuRefreshDonationIntegrationControl === 'function') window.onyuRefreshDonationIntegrationControl();
              finish(true);
            }
          }).catch(function () { /* 다음 확인에서 다시 본다 */ });
        }
        //  준비 동의 다음 단계: SOOP 동의 팝업을 열고, 연결되면(BroadcastChannel 알림 또는 3초마다 상태 확인) 게임을 시작한다.
        function startAsViewer() {
          (window.onyuAuthState || {}).playAsStreamer = false;
          finish(true);
        }
        //  popup: 동의 버튼을 누른 순간 미리 열어 둔 창 → 바로 SOOP 동의 화면으로 보낸다(버튼은 늘 2개만 보임).
        function showConnectStep(popup) {
          if (!connectStep || !connectGo || !connectSkip) { finish(true); return; }
          if (consentActions) consentActions.hidden = true;
          if (checkbox.parentElement) checkbox.parentElement.hidden = true;
          errorEl.hidden = true;
          connectStep.hidden = false;
          connectGo.disabled = false;
          connectGo.onclick = function () { runConnect(null); };
          function runConnect(prePopup) {
            connectGo.disabled = true;
            if (connectStatus) connectStatus.textContent = 'SOOP 동의 화면에서 연결을 마쳐 주세요. 연결되면 자동으로 게임이 시작됩니다.';
            Promise.resolve(window.onyuStartSoopChatConsent(prePopup)).then(function () {
              connectGo.disabled = false;
              stopConnectWait();
              if (typeof BroadcastChannel === 'function') {
                connectChannel = new BroadcastChannel('onyu-soop-consent');
                connectChannel.onmessage = function (event) { if (event.data && event.data.type === 'connected') checkConnected(); };
              }
              var started = Date.now();
              connectTimer = setInterval(function () {
                if (Date.now() - started > 10 * 60 * 1000) { stopConnectWait(); connectGo.disabled = false; if (connectStatus) connectStatus.textContent = '연결이 확인되지 않았어요. 다시 눌러 연결하거나 연결 없이 시작해 주세요.'; return; }
                checkConnected();
              }, 3000);
            }).catch(function (error) {
              console.error('SOOP 방송 연결 시작 실패:', error);
              connectGo.disabled = false;
              if (connectStatus) connectStatus.textContent = 'SOOP 연결을 시작하지 못했어요. 다시 시도하거나 연결 없이 시작해 주세요.';
            });
          }
          connectSkip.onclick = function () { startAsViewer(); };
          connectGo.textContent = popup ? 'SOOP 창 다시 열기' : 'SOOP 방송 연결하기';
          if (popup) runConnect(popup); else connectGo.focus();
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') finish(false); // 창 닫기 = 시작 취소
        }
        checkbox.checked = false;
        accept.disabled = true;
        decline.disabled = false;
        errorEl.hidden = true;
        errorEl.textContent = '';
        checkbox.onchange = function () { accept.disabled = !checkbox.checked; };
        decline.onclick = function () { startAsViewer(); };
        accept.onclick = async function () {
          if (!checkbox.checked || accept.disabled) return;
          accept.disabled = true;
          decline.disabled = true;
          //  클릭한 그 순간에 빈 창을 열어 둬야 팝업 차단 없이 SOOP 동의 화면을 바로 띄울 수 있다.
          var prePopup = typeof window.onyuOpenSoopConsentPopup === 'function' ? window.onyuOpenSoopConsentPopup() : null;
          try {
            if (typeof window.onyuSetDonationIntegrationPreparation !== 'function') throw new Error('동의 저장 기능을 사용할 수 없습니다.');
            var saved = await window.onyuSetDonationIntegrationPreparation(true);
            if (!saved || (saved.status !== 'preparing' && saved.status !== 'active')) {
              var verified = await window.onyuGetDonationIntegrationStatus();
              if (!verified || verified.status !== 'preparing') throw new Error('서버에서 동의 저장을 확인하지 못했습니다.');
            }
            if (typeof window.onyuRefreshDonationIntegrationControl === 'function') await window.onyuRefreshDonationIntegrationControl();
            showConnectStep(prePopup);
          } catch (error) {
            console.error('방송 후원 연동 준비 동의 저장 실패:', error);
            var persisted = false;
            try {
              var latest = await window.onyuGetDonationIntegrationStatus();
              persisted = !!latest && latest.status === 'preparing';
            } catch (_) { /* 확인할 수 없으면 동의가 저장되지 않은 것으로 처리한다. */ }
            if (persisted) {
              if (typeof window.onyuRefreshDonationIntegrationControl === 'function') await window.onyuRefreshDonationIntegrationControl();
              showConnectStep(prePopup);
              return;
            }
            if (prePopup && !prePopup.closed) prePopup.close();
            errorEl.textContent = '동의 기록을 저장하지 못해 게임을 시작할 수 없습니다. 연결을 확인한 뒤 다시 시도하거나 동의하지 않고 나가 주세요.';
            errorEl.hidden = false;
            accept.disabled = !checkbox.checked;
            decline.disabled = false;
          }
        };
        overlay.hidden = false;
        document.addEventListener('keydown', onKeyDown);
        if (startAtConnect) showConnectStep(); else checkbox.focus();
      });
    }).catch(function (error) {
      console.error('방송 후원 연동 준비 상태 확인 실패:', error);
      window.alert('방송 후원 동의 상태를 확인하지 못해 게임을 시작할 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.');
      return false;
    });
  }
  window.onyuRequestDonationPreparationConsent = requestDonationPreparationConsent;
  function startNewGameAfterAccess(preloadedAssets) {
    if (newGamePreparing && !preloadedAssets) return;
    setNewGamePreparing(true);
    var firstChapterId = window.ONYU_CHAPTERS[0].id;
    // 타이틀 화면의 프리로드를 재사용하되, 진입 전용 로딩 화면을 덮어
    // 에셋 준비가 끝날 때까지 현재 화면에서 기다리고 있음을 분명히 알린다.
    onyuPrepareChapterEntry(firstChapterId, {
      skipAccess: true,
      beforeLoad: onyuResetNewGame,
      preloadedAssets: preloadedAssets || onyuPreloadChapterAssets(firstChapterId, { required: true }),
      message: '첫 장면을 준비하고 있어요',
      telemetry: { name: 'game_started', data: { resumed: false } },
      onSettled: function (started) { if (!started) setNewGamePreparing(false); },
    }).then(function (started) {
      setNewGamePreparing(false);
      if (!started) return;
    });
  }
  newGameBtn.addEventListener('click', function () {
    if (newGamePreparing || newGameAccessChecking) return;
    newGameAccessChecking = true;
    setNewGamePreparing(true);
    // 권한 확인과 동시에 첫 챕터 에셋을 준비한다. 권한 모달을 거치는 동안에도
    // 이미지 다운로드가 진행되며, 허용되는 순간에는 이미 준비된 Promise를
    // 그대로 이어받는다.
    var ready = typeof onyuPreloadChapterAssets === 'function'
      ? onyuPreloadChapterAssets(window.ONYU_CHAPTERS[0].id, { required: true })
      : Promise.resolve([]);
    // 권한이 거절되어도 백그라운드 프리로드 실패가 unhandled rejection이 되지
    // 않도록 즉시 소비한다. 허용된 경우에는 아래에서 같은 Promise를 다시 기다린다.
    ready.catch(function () {});
    var access = typeof window.onyuEnsureGameAccess === 'function'
      ? window.onyuEnsureGameAccess()
      : (window.onyuNotifyFreeAccess ? window.onyuNotifyFreeAccess() : alert('게임을 준비하고 있어요. 잠시 후 다시 시도해 주세요.'), Promise.resolve(false));
    Promise.resolve(access).then(function (allowed) {
      newGameAccessChecking = false;
      if (allowed) startNewGameAfterAccess(ready);
      else setNewGamePreparing(false);
    }).catch(function (error) {
      newGameAccessChecking = false;
      setNewGamePreparing(false);
      console.error('게임 접근 권한 확인 실패:', error);
    });
  });

  var continueLoading = false;
  function setContinueLoading(loading) {
    continueLoading = loading;
    continueBtn.disabled = loading;
    continueBtn.classList.toggle('is-disabled', loading);
    if (loading) continueBtn.setAttribute('aria-busy', 'true');
    else continueBtn.removeAttribute('aria-busy');
    continueBtn.textContent = loading ? '이어하는 중…' : '이어하기';
  }

  continueBtn.addEventListener('click', function () {
    if (continueLoading) return;
    var snap = onyuLoadAutosave();
    if (!snap || (typeof onyuIsValidSnapshot === 'function' && !onyuIsValidSnapshot(snap))) {
      if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('save_load_failed', { kind: 'auto', reason: snap ? 'invalid' : 'missing' });
      return;
    }
    setContinueLoading(true);
    Promise.resolve().then(function () { return onyuPrepareChapterEntry(onyuResumeChapterId(snap, true), {
      beforeLoad: function () { onyuApplySnapshot(snap, true); },
      message: '이어하기 데이터를 불러오고 있어요',
      telemetry: { name: 'game_started', data: { resumed: true, chapterId: snap.currentChapterId || '' } },
      onFailure: function (error) {
        if (typeof window.onyuTelemetryTrack === 'function') window.onyuTelemetryTrack('save_load_failed', { kind: 'auto', reason: 'exception' });
        console.error('이어하기 준비 실패:', error);
        alert('저장된 진행을 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
      },
      onSettled: function (started) {
        if (started) return;
        setContinueLoading(false);
      },
    }); }).then(function () {
      // 성공 시에도 화면을 나중에 다시 타이틀로 돌아오는 경우를 대비해
      // 버튼 상태를 복구한다. 현재 플레이 화면에선 보이지 않으므로 영향 없다.
      setContinueLoading(false);
    }).catch(function (error) {
      console.error('이어하기 진입 처리 실패:', error);
      setContinueLoading(false);
    });
  });

  // 회전 안내 화면을 탭하면 그 탭 자체(유효한 사용자 제스처)로 전체화면 재시도 —
  // 일부 모바일 브라우저는 새 게임/이어하기 클릭 시점의 requestFullscreen이 조용히
  // 실패하는 경우가 있어(주소창이 그대로 남음), 세로 화면일 때 계속 떠 있는 이
  // 오버레이가 다시 시도할 자연스러운 탭 지점이 되어준다.
  document.getElementById('rotate-overlay').addEventListener('click', onyuRequestFullscreen);

  document.getElementById('title-chapters').addEventListener('click', function () { onyuNavigateTo('chapters'); });
  document.getElementById('title-gallery').addEventListener('click', function () { onyuNavigateTo('gallery'); });
  document.getElementById('title-save').addEventListener('click', function () { onyuNavigateTo('save'); });
  document.getElementById('title-settings').addEventListener('click', function () { onyuNavigateTo('settings'); });

  // 플레이 화면 상단바 아이콘 — 저장/설정은 플레이 중에도 접근 가능. 같은 'save'
  // 화면이 title-save를 통해서도 열리지만, onyuReturnScreen이 'play'인지 'title'인지에
  // 따라 menus.js가 슬롯 클릭 동작을 저장/불러오기로 다르게 배선한다.
  document.getElementById('play-save-btn').addEventListener('click', function () { onyuNavigateTo('save'); });
  document.getElementById('play-backlog-btn').addEventListener('click', function (e) { e.stopPropagation(); onyuOpenBacklog(); });
  onyuEl.backlogClose.addEventListener('click', function (e) { e.stopPropagation(); onyuCloseBacklog(); });
  onyuEl.backlogOverlay.addEventListener('click', function (e) {
    e.stopPropagation();
    if (e.target === onyuEl.backlogOverlay) onyuCloseBacklog();
  });
  // 대사 중 마우스 휠을 위로 굴리면 지난 대사를 연다(미연시 관례).
  document.getElementById('screen-play').addEventListener('wheel', function (e) {
    if (e.deltaY < 0 && !onyuBacklogIsOpen() && !onyuUiHidden && !e.target.closest('.backlog-overlay')) onyuOpenBacklog();
  }, { passive: true });
  document.getElementById('play-settings-btn').addEventListener('click', function () { onyuNavigateTo('settings'); });

  document.querySelectorAll('[data-back]').forEach(function (btn) {
    btn.addEventListener('click', onyuNavigateBack);
  });

  onyuInitGallerySubtabs();
  onyuInitSettingsControls();

  // 정상 부팅 시엔 페이지 전용 localStorage 타임스탬프 기준으로 24시간에 한 번
  // 시그니처 오프닝을 보여주고 타이틀로 진입한다.
  onyuMaybeShowBootSplash(function () {
    onyuShowScreen('title');
    if (typeof onyuAudioShowUnlockPrompt === 'function') onyuAudioShowUnlockPrompt();
  });
});
