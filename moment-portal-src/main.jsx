import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useSmoothCorners } from '@lisse/react';
import {
  RoundedDrawer,
  RoundedDrawerClose,
  RoundedDrawerContent,
  RoundedDrawerDescription,
  RoundedDrawerProvider,
  RoundedDrawerTitle,
} from 'rounded-drawer';
import 'rounded-drawer/style.css';
import './style.css';

const APP_STORE_URL = 'https://apps.apple.com/app/locket-widget/id1600525061';
const asset = (name) => `${import.meta.env.BASE_URL}assets/${name}`;

function AddReaction() {
  return (
    <svg className="add-reaction" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M13.5176 0.964844C13.818 0.964852 14.1698 0.981471 14.5039 1.00391C15.2116 1.05144 15.745 1.65012 15.7451 2.35938C15.7451 3.12904 15.1203 3.75226 14.3506 3.75098C13.9298 3.75027 13.5654 3.75 13.5176 3.75C7.59045 3.75 2.78531 8.55533 2.78516 14.4824C2.78528 20.4095 7.59043 25.2148 13.5176 25.2148C19.4446 25.2147 24.2499 20.4095 24.25 14.4824C24.25 14.4694 24.2492 14.3798 24.249 14.2441C24.2481 13.2762 25.2082 12.5995 26.1191 12.9268C26.6408 13.1143 27.0068 13.5935 27.0273 14.1475C27.0319 14.2702 27.0352 14.387 27.0352 14.4824C27.035 21.9477 20.9828 27.9999 13.5176 28C6.05222 28 0.000120963 21.9477 0 14.4824C0.000156396 7.01713 6.05225 0.964844 13.5176 0.964844ZM17.7432 17.3525C18.0576 17.2025 18.3992 17.3673 18.3994 17.709C18.3991 18.6257 16.4567 20.5271 13.584 20.5273C10.711 20.5273 8.78158 18.6258 8.78125 17.709C8.78144 17.3673 9.10939 17.2025 9.42383 17.3525L9.43359 17.3574C10.4304 17.8763 11.6062 18.4883 13.584 18.4883C15.5619 18.4882 16.7216 17.8848 17.7139 17.3682L17.7432 17.3525ZM9.56055 10.1807C10.4224 10.1807 11.1756 10.9476 11.1758 12.042C11.1757 13.1091 10.4225 13.875 9.56055 13.875C8.71249 13.8748 7.9874 13.1089 7.9873 12.042C7.98743 10.9477 8.7125 10.1809 9.56055 10.1807ZM17.6064 10.1807C18.4682 10.1809 19.2206 10.9477 19.2207 12.042C19.2206 13.1089 18.4682 13.8748 17.6064 13.875C16.7582 13.875 16.0187 13.1091 16.0186 12.042C16.0187 10.9476 16.7445 10.1807 17.6064 10.1807ZM22.4297 0C23.1988 0 23.8223 0.623478 23.8223 1.39258V4.17773H26.6074C27.3765 4.17773 28 4.80121 28 5.57031C27.9999 6.33936 27.3765 6.96289 26.6074 6.96289H23.8223V9.74805C23.8223 10.5171 23.1988 11.1406 22.4297 11.1406C21.6606 11.1406 21.0371 10.5171 21.0371 9.74805V6.96289H18.252C17.4829 6.96286 16.8594 6.33935 16.8594 5.57031C16.8594 4.80123 17.4829 4.17776 18.252 4.17773H21.0371V1.39258C21.0371 0.623501 21.6606 3.85249e-05 22.4297 0Z" fill="currentColor" />
    </svg>
  );
}

function Plus() {
  return (
    <svg width="17" height="21" viewBox="0 0 17 21" fill="none" aria-hidden="true">
      <path d="M8.5 4.5v12m-6-6h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function Globe() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
      <ellipse cx="12" cy="12" rx="4.5" ry="10" stroke="currentColor" strokeWidth="2" />
      <path d="M2 12h20" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function FlightCaption() {
  return (
    <div className="flight-caption" role="img" aria-label="Flight from AUS to LAX, 2 hours 14 minutes">
      <img className="flight-clouds" src={asset('flight-clouds.svg')} alt="" />
      <span className="flight-airport">AUS</span>
      <span className="flight-route">
        <img className="flight-path" src={asset('flight-path.svg')} alt="" />
        <img className="flight-plane" src={asset('flight-plane.svg')} alt="" />
        <span className="flight-duration">2H 14M</span>
      </span>
      <span className="flight-airport">LAX</span>
    </div>
  );
}

// Decode the photo and give the browser two frames to draw it and the blur while
// still hidden, so the fade does not skip its first frames.
async function afterPaintReady(image, callback) {
  await image.decode().catch(() => {});
  requestAnimationFrame(() => requestAnimationFrame(callback));
}

function MomentPortal() {
  const [sheetOpen, setSheetOpen] = useState(true);
  const photoRef = useRef(null);
  const [photoReady, setPhotoReady] = useState(false);
  const fade = photoReady ? 'fade-in is-ready' : 'fade-in';
  // 0.6 is the iOS and Figma corner smoothing amount.
  useSmoothCorners(photoRef, { radius: 48, smoothing: 0.6 }, { autoEffects: false });

  return (
    <RoundedDrawerProvider>
      <div className={`portal-backdrop ${fade}`} aria-hidden="true">
        <img src={asset('moment.jpg')} alt="" />
      </div>
      <main className="portal-scroll">
        <div className="portal">
          <header className="portal-header">
            <div className="friend-prompt">
              <span className="friend-cluster" aria-hidden="true">
                <i /><i /><i /><i /><i /><i />
                <img src={asset('karima.jpg')} alt="" />
              </span>
              <p>Add your best <br />friends on Locket!</p>
            </div>
            <a className="add-friend" href={APP_STORE_URL} aria-label="Add friends on Locket — open the App Store">
              <Plus />
              <span>Add</span>
            </a>
          </header>
          <figure className="moment">
            <div className={`moment-media ${fade}`}>
              <img
                ref={photoRef}
                className="moment-photo"
                src={asset('moment.jpg')}
                alt="Karima’s view of an airplane on a sunny runway with mountains beyond."
                width="1600"
                height="1600"
                fetchPriority="high"
                onLoad={(event) => afterPaintReady(event.currentTarget, () => setPhotoReady(true))}
                onError={() => setPhotoReady(true)}
              />
              <FlightCaption />
            </div>
            <figcaption className="sender">
              <img className="avatar" src={asset('karima.jpg')} alt="" />
              <span className="byline">
                <span>Karima</span>{' '}
                <span className="byline-on">on</span>{' '}
                <img className="locket-wordmark" src={asset('locket-wordmark.svg')} alt="Locket" />
              </span>
            </figcaption>
          </figure>
          <div className="reply-area">
            <a className="reply-bar" href={APP_STORE_URL} aria-label="Reply to Karima in Locket — open the App Store">
              <span className="reply-placeholder">Reply...</span>
              <span className="reactions" aria-hidden="true">
                <span className="reaction">🔥</span>
                <span className="reaction">💖</span>
                <span className="reaction"><AddReaction /></span>
              </span>
            </a>
          </div>
        </div>
      </main>
      <RoundedDrawer open={sheetOpen} onOpenChange={setSheetOpen}>
        <RoundedDrawerContent className="open-sheet" finalFocus={false}>
          <RoundedDrawerTitle className="visually-hidden">Open this moment</RoundedDrawerTitle>
          <RoundedDrawerDescription className="visually-hidden">
            Open Locket in the App Store, or continue viewing Karima’s photo in your browser.
          </RoundedDrawerDescription>
          <div className="sheet-row">
            <div className="app-identity">
              <img className="app-icon" src={asset('locket-icon.svg')} alt="" />
              <span>Locket</span>
            </div>
            <a className="open-locket" href={APP_STORE_URL}>Open in Locket</a>
          </div>
          <div className="sheet-row">
            <div className="app-identity">
              <span className="browser-icon"><Globe /></span>
              <span>Browser</span>
            </div>
            <RoundedDrawerClose className="continue-button">Continue</RoundedDrawerClose>
          </div>
        </RoundedDrawerContent>
      </RoundedDrawer>
    </RoundedDrawerProvider>
  );
}

createRoot(document.getElementById('root')).render(<MomentPortal />);
