/** Runs before the page paints: marks the login intro as playing unless it was already seen this session.
 *  Kept outside the browser-only splash component so the server can inline the real script. */
export const INTRO_KEY = "dos-intro-seen";
export const introBootScript = `try{if(!sessionStorage.getItem("${INTRO_KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.intro="playing"}}catch(e){}`;
