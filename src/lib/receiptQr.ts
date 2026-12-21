import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { RECEIPT_APP_URL } from './receiptModel';

export const receiptQrSvg = () => renderToStaticMarkup(createElement(QRCodeSVG, { xmlns: 'http://www.w3.org/2000/svg', value: RECEIPT_APP_URL, size: 222, level: 'M', marginSize: 4 }));
let qrPromise: Promise<HTMLImageElement> | undefined;
export const receiptQrImage = () => qrPromise ??= new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => { qrPromise = undefined; reject(new Error('Receipt QR could not be rendered')); };
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(receiptQrSvg());
});
