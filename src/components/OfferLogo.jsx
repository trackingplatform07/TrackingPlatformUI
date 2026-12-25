import React, { useState } from "react";
import { FaGift } from "react-icons/fa";

// An offer's logo, or the gift placeholder when the offer has no usable image
// (only a file name was saved, or the image cannot be loaded) — never a broken image.
const isImageSource = (value) => typeof value === "string" && /^(https?:|data:image\/|blob:|\/)/.test(value.trim());

export default function OfferLogo({ src, imgClassName, placeholderClassName }) {
  const [failed, setFailed] = useState(false);
  if (!isImageSource(src) || failed) {
    return <div className={placeholderClassName} aria-hidden="true"><FaGift /></div>;
  }
  return <img className={imgClassName} src={src} alt="" onError={() => setFailed(true)} />;
}
