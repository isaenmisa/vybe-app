// Declaraciones mínimas de page-flip (StPageFlip), que no publica tipos.
declare module 'page-flip' {
  export interface FlipSettings {
    width: number; height: number; size?: 'fixed' | 'stretch';
    minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number;
    drawShadow?: boolean; flippingTime?: number; usePortrait?: boolean; startZIndex?: number; autoSize?: boolean;
    maxShadowOpacity?: number; showCover?: boolean; mobileScrollSupport?: boolean; clickEventForward?: boolean;
    useMouseEvents?: boolean; swipeDistance?: number; showPageCorners?: boolean; disableFlipByClick?: boolean; startPage?: number;
  }
  export class PageFlip {
    constructor(el: HTMLElement, settings: FlipSettings);
    loadFromHTML(items: HTMLElement[] | NodeListOf<HTMLElement>): void;
    updateFromHtml(items: HTMLElement[] | NodeListOf<HTMLElement>): void;
    destroy(): void;
    flip(page: number, corner?: 'top' | 'bottom'): void;
    flipNext(corner?: 'top' | 'bottom'): void;
    flipPrev(corner?: 'top' | 'bottom'): void;
    turnToPage(page: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): 'portrait' | 'landscape';
    getSettings(): FlipSettings;
    getState(): 'read' | 'flipping' | 'user_fold' | 'fold_corner';
    on(event: 'flip' | 'changeOrientation' | 'changeState' | 'init' | 'update', cb: (e: { data: unknown; object: PageFlip }) => void): PageFlip;
  }
}
