import React from "react";
import Modal from "./Modal";
import ImageWithFallback from "./ImageWithFallback";

interface ImageLightboxProps {
  open: boolean;
  onClose: () => void;
  imageUrl: string;
  title?: string;
  subtitle?: string;
}

export default function ImageLightbox({
  open,
  onClose,
  imageUrl,
  title = "نمای تصویر پزشکی",
  subtitle,
}: ImageLightboxProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} maxWidthClass="max-w-4xl">
      <div className="bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center p-2">
        <ImageWithFallback
          src={imageUrl}
          alt={title}
          className="max-h-[70vh] w-auto object-contain rounded-lg"
        />
      </div>
    </Modal>
  );
}
