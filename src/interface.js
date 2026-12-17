(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));

  const icons = {
    tiles:
      '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/>',
    album:
      '<rect x="6" y="3" width="15" height="15" rx="2"/><path d="M3 7v12a2 2 0 0 0 2 2h12M6 15l4-4 3 3 3-4 5 5"/><circle cx="11" cy="7.5" r="1"/>',
    history: '<path d="M3 11a9 9 0 1 1 2.6 7.4M3 5v6h6M12 7v5l3 2"/>',
    globe:
      '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c-5.3 5.2-5.3 13.8 0 19 5.3-5.2 5.3-13.8 0-19Z"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9a2.8 2.7 0 1 1 4.2 2.4c-.9.55-1.4 1-1.4 2.1M12 17v.1"/>',
    upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    face: '<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 9v1.5m8-1.5v1.5m-4-.5v3h-1m-2.5 2.3a5 5 0 0 0 7 0"/>',
    eye: '<path d="M2 12Q12 -3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    pause:
      '<g fill="currentColor" stroke="none"><rect x="5" y="4" width="5" height="16" rx="1.25"/><rect x="14" y="4" width="5" height="16" rx="1.25"/></g>',
    play: '<path fill="currentColor" d="M6.5 4 20 12 6.5 20Z"/>',
    replay: '<path d="M3.3 9A9 9 0 1 1 4 16M3 3.5V9h5.5"/>',
    sliders:
      '<circle cx="8" cy="7" r="2.6"/><path d="M3 7h2M11 7h10M3 17h10M19 17h2"/><circle cx="16" cy="17" r="2.6"/>',
    full: '<path d="M3 9V4a1 1 0 0 1 1-1h5M15 3h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5"/>',
    exit: '<path d="M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6"/>',
    mouse: '<rect x="5.5" y="2" width="13" height="20" rx="6.5"/><path d="M12 6v4"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    picture:
      '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 4"/>',
    code: '<path d="m7 6-5 6 5 6m10-12 5 6-5 6m-3-15-4 18"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3"/>',
    undo: '<path d="m8 4-5 5 5 5M3 9h11a6 6 0 1 1 0 12h-2"/>',
    heart: '<path d="M12 21 3.8 12.5C-2 5.8 6.9-.5 12 6.3 17.1-.5 26 5.8 20.2 12.5Z"/>',
    shuffle:
      '<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3.5M14 9c1-2 2-3 4-3h3m-3-3 3 3-3 3"/>',
    film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5m-5 6h5M17 9h5m-5 6h5M7 12h10"/>',
    audio: '<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
    folder: '<path d="M3 19V5h7l2 3h9v11z"/>',
    save: '<path d="M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h9v7"/>',
    redo: '<path d="m16 4 5 5-5 5M21 9H10a6 6 0 1 0 0 12h2"/>',
    split: '<path d="M12 2v20M8 6H3v12h5m8-12h5v12h-5"/>',
    music:
      '<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
    ratio: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 11V9h3m9 4v2h-3"/>',
    loop: '<path d="M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3m4 4v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3"/>',
    stack: '<path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
    left: '<path d="m14 6-6 6 6 6"/>',
    right: '<path d="m10 6 6 6-6 6"/>',
    letters: '<path d="M4 8V4h16v4M12 4v16m-4 0h8"/>',
    crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
    rotate: '<path d="M3 9a9 9 0 1 1 2 9M3 3v6h6"/>',
    cut: '<path d="m4 20 16-16M3 16V4h13M8 21h3m4 0h3m3-3v-3m0-4V8"/>',
    scan: '<path d="M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M2 12h20"/>',
  };

  function icon(el, key) {
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[key] + '</svg>';
  }

  all('[data-i]').forEach(el => icon(el, el.dataset.i));

  const strings = {
    portrait: ['پرترهٔ متحرک با حروف', 'Animated ASCII portrait'],
    switchLang: ['English', 'دری'],
    help: ['راهنمای استفاده', 'How to use Glyph'],
    export: ['ذخیره', 'Export'],
    saveAs: ['ذخیرهٔ پرتره', 'Export portrait'],
    play: ['پخش', 'Play'],
    pause: ['توقف', 'Pause'],
    toggle: ['پخش یا توقف', 'Play or pause'],
    palette: ['رنگ حروف', 'Color palette'],
    ember: ['نارنجی', 'Ember'],
    pearl: ['سفید', 'Pearl'],
    mint: ['سبز', 'Mint'],
    sky: ['آبی', 'Sky'],
    iris: ['بنفش', 'Iris'],
    rose: ['گلابی', 'Rose'],
    photo: ['رنگ‌های خود عکس', 'Photo colors'],
    full: ['تمام‌صفحه', 'Full screen'],
    exitFull: ['خروج از تمام‌صفحه', 'Exit full screen'],
    close: ['بستن', 'Close'],
    chars: ['نوع حروف', 'Characters'],
    detail: ['جزئیات', 'Detail'],
    motion: ['شدت حرکت', 'Motion'],
    speed: ['سرعت', 'Speed'],
    glow: ['درخشش', 'Glow'],
    particles: ['حروف شناور', 'Floating letters'],
    gaze: ['پلک زدن و حرکت چشم‌ها', 'Blink and follow cursor'],
    cutout: ['حذف زمینهٔ سفید', 'Remove white backdrop'],
    sample: ['بازگشت به نمونه', 'Load sample'],
    undo: ['برگشت', 'Undo'],
    apply: ['تأیید', 'Apply'],
    cancel: ['لغو', 'Cancel'],

    step0: [
      '۱ از ۳  ·  وسط چشم سمت چپ تصویر را نشان بده.',
      '1 of 3  ·  Mark the center of the eye on the left of the photo.',
    ],
    step1: [
      '۲ از ۳  ·  وسط چشم سمت راست تصویر را نشان بده.',
      '2 of 3  ·  Mark the center of the eye on the right of the photo.',
    ],
    step2: ['۳ از ۳  ·  پایین چانه را نشان بده.', '3 of 3  ·  Mark the bottom of the chin.'],
    step3: ['جای هر سه نقطه را ببین و «تأیید» را بزن.', 'Check all three points, then select Apply.'],
    eyeError: ['چشم دوم باید سمت راست چشم اول باشد.', 'Mark the second eye to the right of the first.'],
    chinError: ['نقطهٔ چانه باید پایین‌تر از هر دو چشم باشد.', 'Mark the chin below both eyes.'],
    failed: ['فایل ذخیره نشد. دوباره امتحان کن.', 'Couldn’t save the file. Try again.'],
    canceled: ['ساخت فایل لغو شد.', 'Export canceled.'],

    gallery: ['قالب‌ها', 'Templates'],
    galleryHint: [
      'برای تغییر رنگ و افکت، یک قالب سه‌صحنه‌ای انتخاب کن. با «برگشت» می‌توانی تنظیمات قبلی را برگردانی.',
      'Pick a three-scene template to change the colors and effects. Undo restores your previous settings.',
    ],
    photoStory: ['داستان تصویری', 'Photo story'],
    slides: ['نمایش عکس‌ها', 'Slideshow'],
    couple: ['داستان دو نفره', 'Love story'],
    coupleHelp: [
      'دو عکس انتخاب کن. اول هر عکس جداگانه نمایش داده می‌شود و در آخر هر دو را در یک قلب می‌بینی.',
      'Choose two photos. They appear one at a time, then together in a heart.',
    ],
    slidesHelp: [
      '۲ تا ۱۲ عکس انتخاب کن. با پیکان‌ها جایشان را عوض کن.',
      'Choose 2 to 12 photos. Use the arrows to reorder them.',
    ],
    twoPhotos: ['۲ عکس', '2 photos'],
    manyPhotos: ['۲ تا ۱۲ عکس', '2 to 12 photos'],
    addPhotos: ['افزودن عکس', 'Add photos'],
    emptyPhotos: ['پاک کردن فهرست', 'Clear list'],
    makeStory: ['ساخت کلیپ', 'Create story'],
    keepSound: ['حفظ صدای فعلی', 'Keep current audio'],
    seconds: ['مدت به ثانیه', 'Duration in seconds'],
    removePhoto: ['حذف عکس', 'Remove photo'],
    earlier: ['یک جای عقب', 'Move earlier'],
    later: ['یک جای جلو', 'Move later'],
    invalidAlbum: [
      'فقط عکس انتخاب کن. برای «داستان دو نفره» ۲ عکس و برای «نمایش عکس‌ها» ۲ تا ۱۲ عکس لازم است.',
      'Choose only photos. Love story takes 2 photos and Slideshow takes 2 to 12.',
    ],
    badTime: [
      'مدت کلیپ را به ثانیه بنویس. یک عدد صحیح از ۵ تا ۶۰ وارد کن.',
      'Enter a whole number from 5 to 60 seconds.',
    ],
    busyAlbum: ['آماده‌سازی عکس‌ها…', 'Preparing photos…'],
    photos: ['عکس', 'photos'],
    storyWarning: [
      'فایل HTML بی‌صداست و یک کاپی از هر عکس آلبوم را در خود دارد.',
      'The HTML viewer is silent and includes a copy of every photo in the album.',
    ],

    backup: ['ذخیرهٔ خودکار و بازیابی', 'Autosave & recovery'],
    saveAuto: ['ذخیرهٔ خودکار برای این جلسه', 'Autosave this session'],
    saveHint: [
      'این مرورگر فقط آخرین نسخهٔ پروژه را با عکس‌ها و صدا نگه می‌دارد. با باز کردن کمره، ذخیرهٔ خودکار خاموش می‌شود. برای نگه داشتن یک کاپی جدا، «ذخیرهٔ پروژه» را بزن.',
      'This browser keeps one draft, including your media. Each save replaces the last. Opening the webcam turns autosave off. Use Save project to keep a separate copy.',
    ],
    recover: ['بازیابی نسخه', 'Restore draft'],
    erase: ['حذف نسخه', 'Delete draft'],
    eraseConfirm: ['تأیید حذف', 'Confirm deletion'],
    draftEmpty: ['نسخه‌ای برای بازیابی نیست.', 'No draft saved yet.'],
    draftError: [
      'نسخهٔ خودکار در دسترس نیست. از منوی «پروژه» گزینهٔ «ذخیرهٔ پروژه» را بزن.',
      'Draft storage is unavailable. Use Save project to keep a copy.',
    ],
    draftSaved: ['آخرین ذخیره', 'Last saved'],
    draftPending: ['در حال ذخیره…', 'Saving…'],
    draftCam: [
      'تا وقتی کمره روشن است، ذخیرهٔ خودکار خاموش می‌ماند.',
      'Autosave is off while the webcam is on.',
    ],

    titleFont: ['فونت نوشته', 'Title font'],
    titleColor: ['رنگ متن', 'Color'],
    titleSize: ['اندازهٔ نوشته', 'Text size'],
    autoFont: ['فونت خودکار', 'Auto font'],
    rise: ['حرکت به بالا', 'Rise'],
    pulse: ['تپش', 'Pulse'],
    globe: ['کرهٔ دیجیتال', 'Digital globe'],
    irisScan: ['اسکن عنبیه', 'Iris scan'],
    printScan: ['اسکن اثر انگشت', 'Fingerprint'],
    hackerStory: ['شبکهٔ سبز', 'Green network'],
    cinemaStory: ['سینمایی', 'Cinema'],
    birthdayStory: ['تولد', 'Birthday'],
    anniversaryStory: ['سالگرد', 'Anniversary'],
    starsStory: ['شب پرستاره', 'Starry night'],
    signalStory: ['موج دیجیتال', 'Digital wave'],
    wish: ['تولدت مبارک!', 'Happy birthday!'],
    anniversaryWish: ['سالگردمان مبارک', 'Happy anniversary'],
    pairWish: ['قصهٔ ما دو نفر', 'Our story'],
    hearts: ['قلب نورانی', 'Heart Glow'],
    petals: ['گلبرگ رز', 'Rose Petals'],
    starlight: ['نور ستاره‌ها', 'Starlight'],
    musicbox: ['جعبهٔ موسیقی', 'Music box'],
    romance: ['عاشقانه', 'Romance'],
    remix: ['ترکیب تصادفی', 'Shuffle effects'],

    title: ['متن روی تصویر', 'On-screen text'],
    style: ['سبک نوشته', 'Text style'],
    position: ['جای نوشته', 'Position'],
    type: ['تایپ تدریجی', 'Typing'],
    fixed: ['ثابت', 'Fixed'],
    love: ['عاشقانه', 'Romantic'],
    top: ['بالا', 'Top'],
    bottom: ['پایین', 'Bottom'],
    center: ['وسط', 'Center'],
    nextLine: ['جملهٔ عاشقانهٔ بعدی', 'Next love note'],
    clearTitle: ['پاک کردن متن', 'Clear text'],
    titleHint: [
      'پیامت را بنویس یا با دکمهٔ قلب یک جملهٔ عاشقانه انتخاب کن.',
      'Write a message or use the heart button to pick a love note.',
    ],
    love1: ['تو دلیل لبخند منی', 'You are the reason I smile'],
    love2: ['خانه برایم همان‌جاست که تو باشی', 'Home is wherever you are'],
    love3: ['در میان این همه ستاره، چشمم به توست', 'All these stars, and I only see you'],
    love4: ['هنوز هم دیدنت دلم را می‌لرزاند', 'You still give me butterflies'],
    love5: ['کاش همین لحظه تا همیشه بماند', 'I wish this moment could last forever'],
    love6: ['با تو، حتی سکوت هم زیباست', 'Even silence is beautiful with you'],

    openPreset: ['باز کردن سبک', 'Load preset'],
    savePreset: ['ذخیرهٔ سبک بدون عکس و متن', 'Save preset without media or text'],
    presetError: ['فایل سبک را بررسی کن و دوباره امتحان کن.', 'Check the preset file and try again.'],
    presetDone: ['سبک تصویر تغییر کرد.', 'Preset applied.'],

    story: ['سه صحنه', '3 scenes'],
    scene: ['صحنه', 'Scene'],
    transition: ['تغییر صحنه', 'Transition'],
    sceneHint: [
      'اول صحنه را انتخاب کن، بعد رنگ و افکتش را تغییر بده.',
      'Pick a scene, then change its colors and effect.',
    ],
    fade: ['محو تدریجی', 'Fade'],
    wipe: ['عبور خطی', 'Wipe'],
    cut: ['برش مستقیم', 'Cut'],

    reframe: ['تنظیم قاب', 'Reframe'],
    fitFace: ['قاب چهره', 'Fit face'],
    gridHint: [
      '«تنظیم قاب» را بزن و عکس را بکش. با دو انگشت یا چرخ ماوس زوم کن. برای برگشت به قاب اول دو بار کلیک کن.',
      'Select Reframe and drag the photo. Pinch or scroll to zoom. Double-click to reset the frame.',
    ],
    cameraMove: ['حرکت دوربین', 'Camera motion'],
    still: ['ثابت', 'Still'],
    drift: ['حرکت آرام', 'Drift'],
    dolly: ['نزدیک و دور', 'Dolly'],

    score: ['صدای فیلم', 'Sound FX'],
    off: ['خاموش', 'Off'],
    radar: ['رادار', 'Radar'],
    synth: ['الکترونیک', 'Synth'],
    scoreLevel: ['بلندی صدای فیلم', 'FX volume'],
    vortex: ['گردباد حروف', 'Vortex'],
    wire: ['توری سه‌بعدی', 'Wireframe'],

    upload: ['انتخاب فایل', 'Import'],
    project: ['پروژه', 'Project'],
    save: ['ذخیرهٔ پروژه', 'Save project'],
    open: ['باز کردن پروژه', 'Open project'],
    redo: ['انجام دوباره', 'Redo'],
    projectPrivacy: [
      'فایل پروژه عکس‌ها، ویدیو، آهنگ و فونت انتخابی‌ات را هم در خود دارد. آن را در جای امن نگه دار.',
      'Project files include your media and any fonts you added. Keep them private.',
    ],

    compare: ['مقایسه', 'Compare'],
    camera: ['کمره', 'Webcam'],
    stopCam: ['گرفتن عکس و بستن', 'Freeze & stop'],
    music: ['موسیقی', 'Music'],
    aspect: ['نسبت تصویر', 'Aspect ratio'],
    seek: ['زمان پخش', 'Seek'],
    loop: ['پخش تکراری', 'Loop animation'],
    replay: ['پخش از اول', 'Replay'],
    effects: ['افکت‌ها', 'Effects'],
    previous: ['افکت‌های قبلی', 'Previous effects'],
    next: ['افکت‌های بعدی', 'Next effects'],

    tools: ['ابزارها', 'Tools'],
    look: ['تنظیمات', 'Adjust'],
    letters: ['حروف', 'Type'],
    crop: ['برش', 'Frame'],
    source: ['رسانه', 'Media'],
    reset: ['بازنشانی', 'Reset'],
    gradient: ['طیف رنگ', 'Gradient'],
    low: ['تیره', 'Shadows'],
    high: ['روشن', 'Highlights'],
    contrast: ['کنتراست', 'Contrast'],
    animation: ['حرکت', 'Animation'],
    sharpness: ['وضوح', 'Sharpness'],
    brightness: ['روشنایی', 'Brightness'],
    duration: ['مدت', 'Duration'],
    size: ['اندازهٔ حروف', 'Type size'],
    zoom: ['بزرگ‌نمایی', 'Zoom'],
    panX: ['موقعیت افقی', 'Horizontal'],
    panY: ['موقعیت عمودی', 'Vertical'],
    background: ['پس‌زمینه', 'Background'],

    text: ['متن دلخواه', 'Custom text'],
    customHelp: [
      'یک نام یا جملهٔ کوتاه بنویس تا چهره از حروفش ساخته شود. تا ۶۴ حرف جا داری.',
      'Type up to 64 characters. The letters in your text form the portrait.',
    ],
    font: ['فونت', 'Font'],
    importFont: ['انتخاب فونت از دستگاه', 'Load local font'],
    mono: ['تک‌فاصله', 'Monospace'],
    sans: ['ساده', 'Sans serif'],
    serif: ['سریف', 'Serif'],
    arabic: ['نوتو عربی', 'Noto Sans Arabic'],
    custom: ['دلخواه', 'Custom'],
    classic: ['کلاسیک', 'Classic'],
    binary: ['دودویی', 'Binary'],
    code: ['کُد', 'Code'],
    minimal: ['ساده', 'Minimal'],
    latin: ['انگلیسی', 'English'],
    russian: ['روسی', 'Russian'],
    dari: ['دری و فارسی', 'Dari / Persian'],
    pashto: ['پشتو', 'Pashto'],

    mask: ['حذف خودکار پس‌زمینه', 'Remove background'],
    unmask: ['برگرداندن پس‌زمینه', 'Restore background'],
    maskHelp: [
      'عکسی با پس‌زمینهٔ ساده انتخاب کن. اگر کمره روشن است، اول «گرفتن عکس و بستن» را بزن.',
      'Photos with a plain background work best. For a webcam photo, select Freeze & stop first.',
    ],
    change: ['تغییر عکس یا ویدیو', 'Replace photo or video'],
    align: ['نقاط چهره', 'Face landmarks'],
    auto: ['تشخیص خودکار', 'Detect face'],
    manual: ['بررسی و تنظیم دستی', 'Review & adjust'],
    found: [
      'جای چشم‌ها و لب‌ها پیدا شد. جای چانه تقریبی است.',
      'Eyes and lips found. The chin position is an estimate.',
    ],
    manualDone: ['نقاط چهره تنظیم شد.', 'Face landmarks set.'],
    notFound: [
      'چهره پیدا نشد. با «بررسی و تنظیم دستی» جای چشم‌ها و چانه را نشان بده.',
      'No face found. Use Review & adjust to mark the eyes and chin.',
    ],
    soundHint: [
      'یک آهنگ انتخاب کن تا حروف با ضرب آن حرکت کنند.',
      'Choose a song to make the letters move to the beat.',
    ],
    addTrack: ['انتخاب آهنگ', 'Choose music'],
    removeTrack: ['حذف آهنگ', 'Remove track'],
    mute: ['بی‌صدا', 'Mute audio'],

    guide: [
      'عکس یا ویدیو را روی صفحه بکش و یک افکت انتخاب کن. در «حروف» پیامت را بنویس. روی تصویر کلیک کن تا حروف موج بزنند. برای ادامهٔ کار در آینده، از منوی «پروژه» گزینهٔ «ذخیرهٔ پروژه» را بزن.',
      'Drop a photo or video here and pick an effect. Add a message in Type. Click the portrait to send a ripple through the letters. To keep editing later, choose Save project from the Project menu.',
    ],
    privacy: [
      'برنامه در همین مرورگر کار می‌کند. فایل‌هایت به جایی فرستاده نمی‌شوند.',
      'Your files stay on this device. The editor runs in your browser.',
    ],

    resolution: ['کیفیت', 'Resolution'],
    fps: ['فریم در ثانیه', 'Frame rate'],
    transparent: ['پس‌زمینهٔ شفاف', 'Transparent background'],
    recording: ['در حال ساخت فایل', 'Preparing export'],
    keep: [
      'تا فایل آماده نشده، همین صفحه را باز نگه دار و به صفحهٔ دیگری نرو.',
      'Keep this tab visible until the file is ready.',
    ],

    drop: [
      'عکس‌ها، ویدیو، آهنگ یا فایل پروژه را این‌جا رها کن',
      'Drop photos, a video, a song or a project here',
    ],
    invalid: [
      'فایل باز نشد. فرمت آن را بررسی کن یا فایل دیگری انتخاب کن.',
      'Couldn’t open the file. Check its format or try a different file.',
    ],
    camError: [
      'کمره روشن نشد. ببین مرورگر اجازهٔ دسترسی به کمره را دارد یا نه.',
      'Couldn’t start the webcam. Check the camera permissions in your browser.',
    ],
    camWait: [
      'به مرورگر اجازه بده از کمره استفاده کند. برای لغو، دوباره «کمره» را بزن.',
      'Allow camera access in your browser. Select Webcam again to cancel.',
    ],
    audioError: [
      'صدا پخش نشد. یک فایل MP3 یا WAV را امتحان کن.',
      'Couldn’t play the audio. Try an MP3 or WAV file.',
    ],
    fontError: [
      'فونت باز نشد. یک فایل TTF، OTF، WOFF یا WOFF2 را امتحان کن.',
      'Couldn’t load the font. Try a TTF, OTF, WOFF or WOFF2 file.',
    ],
    glyphSample: ['پرترهٔ نمونه', 'Sample portrait'],
    frozen: ['عکس کمره', 'Webcam snapshot'],
    projectError: [
      'پروژه باز نشد. فایلی را انتخاب کن که با «ذخیرهٔ پروژه» ساخته‌ای.',
      'Couldn’t open the project. Choose the .glyph.json file you saved in Glyph.',
    ],
    formatError: [
      'ویدیو یا انیمیشن ساخته نشد. کیفیت را پایین بیاور یا فرمت دیگری انتخاب کن.',
      'Can’t export at these settings. Try a lower resolution or another format.',
    ],
    soundError: [
      'مرورگر نتوانست صدا را ذخیره کند. «بی‌صدا» را بزن یا فرمت دیگری انتخاب کن.',
      'Couldn’t export the audio. Select Mute audio or try another format.',
    ],

    htmlHint: [
      'فایل HTML بدون صدا و آفلاین پخش می‌شود. یک تصویر ثابت و فونت دلخواهت را هم در خود دارد.',
      'Plays offline without sound. Includes one still frame and any custom font in use.',
    ],
    gifHint: [
      'بدون صدا، تا ۷۲۰ پیکسل و ۲۰ فریم در ثانیه. اندازهٔ تصویر در کلیپ‌های طولانی کوچک‌تر می‌شود.',
      'Silent, up to 720 px and 20 fps. Longer clips use smaller frames.',
    ],
    soundOn: ['همراه صدا', 'With audio'],
    silent: ['بدون صدا', 'Silent'],
    codecHint: [
      'کیفیت و سرعت ساخت به دستگاه و مرورگر بستگی دارد.',
      'Quality and encoding speed depend on your device and browser.',
    ],
    txtHint: [
      'برای این‌که حروف جابه‌جا نشوند، فایل را با فونت تک‌فاصله باز کن.',
      'Use a monospace font to keep the letters lined up.',
    ],
    pngHint: ['همین لحظه از کلیپ به شکل عکس ذخیره می‌شود.', 'Saves the current frame as an image.'],
    svgHint: [
      'حروف و متن با رنگ‌های انتخابی ذخیره می‌شوند. اگر فونت دلخواه داری، آن را روی دستگاه دیگر هم نصب کن.',
      'Keeps the letters, title and colors. Install custom fonts on any device you use to view the file.',
    ],
    rotatedLeft: ['چرخش به چپ', 'Rotate left'],
    rotatedRight: ['چرخش به راست', 'Rotate right'],

    phosphor: ['سبز نئون', 'Neon green'],
    console: ['حالت هکری', 'Hacker mode'],
    cipher: ['باران کُد', 'Cipher Rain'],
    trace: ['اسکن چهره', 'Face Scan'],
    signal: ['سیگنال شبح', 'Ghost Signal'],
    crt: ['خطوط مانیتور قدیمی', 'CRT scanlines'],
    hud: ['نمایش ترمینال', 'Terminal overlay'],
    density: ['تراکم کُدها', 'Code density'],
    caption: ['متن ترمینال', 'Terminal message'],

    matrix: ['باران ماتریکس', 'Matrix Rain'],
    glitch: ['گلیچ', 'Glitch'],
    reveal: ['تبدیل به حروف', 'Human to ASCII'],
    burst: ['انفجار ذرات', 'Particle Burst'],
    hologram: ['هولوگرام', 'Hologram'],
    parallax: ['عمق سه‌بعدی', '3D Parallax'],
    dna: ['مارپیچ DNA', 'DNA Helix'],
    terminal: ['ترمینال', 'Terminal'],
    typewriter: ['ماشین تحریر', 'Typewriter'],
    wave: ['موج', 'Wave'],
    orbit: ['مدار', 'Orbit'],
    prism: ['منشور', 'Prism'],
    embers: ['جرقه‌ها', 'Embers'],
    scan: ['اسکن', 'Scan Lines'],
    echo: ['پژواک', 'Echo'],
  };

  let language = 0;
  try {
    if (localStorage.getItem('glyph-language') === 'en') language = 1;
  } catch {
    // Local file access can disable browser storage.
  }

  const effects = {
    cipher: 'phosphor',
    trace: 'phosphor',
    signal: 'phosphor',
    globe: 'phosphor',
    irisScan: 'phosphor',
    printScan: 'phosphor',
    wire: 'sky',
    vortex: 'phosphor',
    hearts: 'rose',
    petals: 'rose',
    starlight: 'iris',
    classic: 'ember',
    matrix: 'mint',
    glitch: 'rose',
    reveal: 'pearl',
    burst: 'ember',
    hologram: 'sky',
    parallax: 'iris',
    dna: 'mint',
    terminal: 'mint',
    typewriter: 'pearl',
    wave: 'sky',
    orbit: 'rose',
    prism: 'iris',
    embers: 'ember',
    scan: 'sky',
    echo: 'rose',
  };

  const ranges = {
    titleSize: [0.6, 1.8, 0.05],
    scoreLevel: [0, 1, 0.01],
    density: [0, 1, 0.01],
    detail: [50, 175, 1],
    brightness: [0.5, 1.5, 0.01],
    contrast: [0.5, 2, 0.01],
    sharpness: [0, 2, 0.01],
    glow: [0, 1, 0.01],
    motion: [0, 2, 0.01],
    speed: [0.25, 2, 0.05],
    duration: [5, 60, 1],
    size: [0.7, 1.4, 0.01],
    zoom: [1, 3, 0.01],
    panX: [-1, 1, 0.01],
    panY: [-1, 1, 0.01],
  };

  const swatches = {
    phosphor: '#3dff65',
    ember: '#ff762d',
    pearl: '#f1f0eb',
    mint: '#31dc97',
    sky: '#49caff',
    iris: '#b487ff',
    rose: '#ff679a',
    photo: 'conic-gradient(#ffca62,#e85a6b,#9654fe,#498aff,#25d8aa,#ffca62)',
    gradient: 'linear-gradient(140deg,#ffe27c,#f6623e,#922ad2)',
  };

  const alphabet = {
    classic: '.,:;!-~=+ivx?toafnuJXpZCkhw8O0%#@M',
    binary: '01001000 01101001',
    minimal: '.:-=+*#%@',
    code: '.:<>/[]{}()!$&%#@',
    latin: 'Abcdefghijklmnopqrstuvwxyz',
    russian: 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШ',
    dari: 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی',
    pashto: 'ا ب پ ت ټ ث ج چ ح خ څ ځ د ډ ذ ر ړ ز ژ ږ ښ ګ ڼ ې',
    custom: '',
  };

  const t = key => strings[key]?.[language] ?? key;
  const label = (el, key) => {
    el.dataset.label = key;
    el.title = t(key);
    el.setAttribute('aria-label', t(key));
  };
  const pressed = (el, val) => el.setAttribute('aria-pressed', String(!!val));
  const fill = el =>
    el.style.setProperty(
      '--fill',
      (100 * (el.valueAsNumber - Number(el.min))) / (Number(el.max) - Number(el.min)) + '%'
    );
  function choose(parent, key, options) {
    options.forEach(value => {
      const btn = document.createElement('button');
      btn.dataset.key = key;
      btn.dataset.value = value;
      if (key === 'palette') {
        btn.dataset.label = value;
        btn.style.setProperty('--swatch', swatches[value]);
      } else if (key === 'effect') {
        const canvas = document.createElement('canvas');
        const caption = document.createElement('span');
        canvas.width = 240;
        canvas.height = 160;
        caption.dataset.t = value;
        btn.dataset.label = value;
        btn.append(canvas, caption);
      } else btn.textContent = String(value).toUpperCase();
      $(parent).append(btn);
    });
  }
  choose('strip', 'effect', Object.keys(effects));
  $('effectCount').textContent = Object.keys(effects).length;
  choose('swatches', 'palette', Object.keys(swatches));
  choose('ratios', 'aspect', ['16:9', '9:16', '1:1', '4:5']);
  choose('formats', 'format', ['mp4', 'webm', 'gif', 'png', 'svg', 'txt', 'html']);
  choose('fps', 'fps', [24, 30, 60]);
  function options(id, names) {
    names.forEach(value => {
      const opt = new Option('', value);
      opt.dataset.t = value;
      $(id).append(opt);
    });
  }
  options('titleStyle', ['type', 'love', 'fade', 'rise', 'pulse', 'fixed']);
  options('storyBlend', ['fade', 'wipe', 'cut']);
  options('titleFont', ['auto', 'sans', 'serif', 'mono', 'arabic', 'custom']);
  $('titleFont').options[0].dataset.t = 'autoFont';
  options('titlePosition', ['top', 'center', 'bottom']);
  options('motionPath', ['still', 'drift', 'dolly']);
  options('blend', ['fade', 'wipe', 'cut']);
  for (const id of ['score', 'quickScore']) options(id, ['off', 'terminal', 'radar', 'synth', 'musicbox']);
  $('quickScore').options[0].dataset.t = 'score';
  options('chars', Object.keys(alphabet));
  options('font', ['mono', 'sans', 'serif', 'arabic', 'custom']);
  for (const node of all('[data-ranges]')) {
    node.dataset.ranges.split(' ').forEach(key => {
      const [min, max, step] = ranges[key];
      const field = document.createElement('label');
      field.innerHTML = `<span class="row"><span data-t="${key}"></span><output dir="ltr"></output></span>
        <input type="range" min="${min}" max="${max}" step="${step}" data-label="${key}" data-prop="${key}">`;
      node.append(field);
    });
  }
  for (const [name, shortcut] of Object.entries({
    toggle: 'Space',
    undo: 'Ctrl Z',
    redo: 'Ctrl Shift Z',
    save: 'Ctrl S',
    open: 'Ctrl O',
    full: 'F',
    export: 'Ctrl E',
  })) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = '<span data-t="' + name + '"></span><kbd>' + shortcut + '</kbd>';
    $('keys').append(row);
  }
  label($('ccw'), 'rotatedLeft');
  label($('cw'), 'rotatedRight');
  function translate(switchLang = false) {
    if (switchLang) language = 1 - language;
    document.documentElement.lang = language ? 'en' : 'fa-AF';
    all('.localized').forEach(el => (el.dir = language ? 'ltr' : 'rtl'));
    all('[data-t]').forEach(el => (el.textContent = t(el.dataset.t)));
    all('[data-label]').forEach(el => label(el, el.dataset.label));
    $('lang').lastElementChild.textContent = language ? 'دری' : 'EN';
    if (!switchLang) return;
    try {
      localStorage.setItem('glyph-language', language ? 'en' : 'fa');
    } catch {
      // Some browsers disable storage for local files.
    }
  }
  translate();

  function formatRange(key, value) {
    if (key === 'duration') return value + ' s';
    if (key === 'speed' || key === 'zoom') return value + '×';
    if (key === 'detail') return String(value);
    return Math.round(value * 100) + '%';
  }

  function sync(config) {
    all('[data-prop]').forEach(el => {
      const key = el.dataset.prop,
        value = config[key];
      if (el.type === 'checkbox') el.checked = value;
      else if (el.value !== String(value)) el.value = value;
      if (el.type === 'range') {
        fill(el);
        el.parentElement.querySelector('output').textContent = formatRange(key, value);
      }
    });
    all('[data-key]').forEach(b => pressed(b, String(config[b.dataset.key]) === b.dataset.value));
    const cinema = effects[config.effect] === 'phosphor';
    document.body.classList.toggle('cinematic', cinema);
    $('cinema').hidden = !['cipher', 'trace', 'signal', 'globe', 'irisScan', 'printScan'].includes(
      config.effect
    );
    document.body.classList.toggle('romantic', ['hearts', 'petals', 'starlight'].includes(config.effect));
    $('clearTitle').disabled = !config.title;
    $('volume').hidden = config.score === 'off';
    $('quickScore').parentElement.classList.toggle('active', config.score !== 'off');
    $('captionRow').hidden = !config.hud;
    $('modeName').textContent = config.effect.toUpperCase();
    $('gradient').hidden = config.palette !== 'gradient';
    $('colorName').textContent = t(config.palette);
    $('glyphPreview').textContent = alphabet[config.chars] || config.text;
    $('angle').textContent = config.rotate + '°';
    $('speedCycle').textContent = config.speed + '×';
    pressed($('loop'), config.loop);
  }
  let timer;
  function toast(msg, timeout = 3800) {
    clearTimeout(timer);
    $('toast').hidden = !msg;
    $('toast').textContent = msg || '';
    if (msg) timer = setTimeout(() => ($('toast').hidden = true), timeout);
  }
  function download(blob, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  window.GlyphUI = {$, all, t, label, pressed, fill, icon, effects, translate, sync, toast, download};
})();
