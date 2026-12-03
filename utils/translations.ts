
export type Lang = 'en' | 'zh';

export const translations = {
  en: {
    settings: "Settings",
    uploadImage: "Upload Image",
    replaceImage: "Replace Image",
    ratio: "Ratio",
    adjustments: "Adjustments",
    padding: "Padding",
    rounding: "Rounding",
    shadow: "Shadow",
    background: "Background",
    gradient: "Gradient",
    solid: "Solid",
    angle: "Angle",
    noiseOpacity: "Noise Opacity",
    grainSize: "Grain Size",
    uploadPromptTitle: "Upload Screenshot",
    uploadPromptDesc: "Click, drag & drop, or paste (Ctrl/⌘+V) an image",
    export: "Export",
    saving: "Saving...",
    changeImage: "Change Image",
    socialLink: "@lessnoise365",
    processing: "Processing...",
    exportFailed: "Failed to export image. Please try again.",
    invalidFile: "Please choose an image file.",
    loadFailed: "This image could not be opened.",
    frame: "Frame",
    frameDefault: "Plain",
    frameGlass: "Glass",
    frameStack: "Stack",
    customColor: "Custom color",
    switchLang: "切换到中文",
  },
  zh: {
    settings: "设置",
    uploadImage: "上传图片",
    replaceImage: "更换图片",
    ratio: "比例",
    adjustments: "调整",
    padding: "边距",
    rounding: "圆角",
    shadow: "阴影",
    background: "背景",
    gradient: "渐变",
    solid: "纯色",
    angle: "角度",
    noiseOpacity: "噪点强度",
    grainSize: "颗粒大小",
    uploadPromptTitle: "上传截图",
    uploadPromptDesc: "点击、拖拽或粘贴（Ctrl/⌘+V）图片",
    export: "导出",
    saving: "保存中...",
    changeImage: "更换图片",
    socialLink: "@lessnoise365",
    processing: "处理中...",
    exportFailed: "导出失败，请重试。",
    invalidFile: "请选择图片文件。",
    loadFailed: "无法打开该图片。",
    frame: "边框",
    frameDefault: "无",
    frameGlass: "玻璃",
    frameStack: "叠层",
    customColor: "自定义颜色",
    switchLang: "Switch to English",
  }
};

export type Translation = typeof translations['en'];

export const detectLang = (): Lang => {
  try {
    const saved = localStorage.getItem('nicepic-lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    /* storage unavailable */
  }
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en';
};

export const saveLang = (lang: Lang) => {
  try {
    localStorage.setItem('nicepic-lang', lang);
  } catch {
    /* storage unavailable */
  }
};
