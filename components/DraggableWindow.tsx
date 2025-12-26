
import React, { useState, useEffect, useRef } from 'react';

interface DraggableWindowProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  initialPosition: { x: number; y: number };
  zIndex: number;
  onFocus: () => void;
  icon?: React.ReactNode;
  headerColor?: string;
  borderColor?: string;
}

export const DraggableWindow: React.FC<DraggableWindowProps> = ({
  title,
  isOpen,
  onClose,
  children,
  initialPosition,
  zIndex,
  onFocus,
  icon,
  headerColor = 'bg-gray-800',
  borderColor = 'border-gray-600'
}) => {
  const [position, setPosition] = useState(initialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });

  // Reset position if re-opened? Optional, keeping state persists position which is nice.

  const handleMouseDown = (e: React.MouseEvent) => {
    onFocus(); // Bring to front
    setIsDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        setPosition({
          x: e.clientX - dragOffset.current.x,
          y: e.clientY - dragOffset.current.y
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  if (!isOpen) return null;

  return (
    <div
      onMouseDown={onFocus} // Focus on click anywhere in window
      style={{
        top: position.y,
        left: position.x,
        zIndex: zIndex,
      }}
      className={`fixed w-full max-w-md rounded-lg shadow-2xl flex flex-col overflow-hidden border-4 ${borderColor} bg-gray-900`}
    >
      {/* Header / Drag Handle */}
      <div
        onMouseDown={handleMouseDown}
        className={`${headerColor} p-2 flex justify-between items-center cursor-move select-none border-b ${borderColor}`}
      >
        <div className="flex items-center gap-2 text-white font-bold pixel-font text-sm pointer-events-none">
          {icon}
          <span>{title}</span>
        </div>
        <button
          onMouseDown={(e) => e.stopPropagation()} // Prevent drag when clicking close
          onClick={onClose}
          className="text-gray-300 hover:text-white bg-black/20 hover:bg-red-500/50 rounded px-2"
        >
          ✕
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto max-h-[60vh] custom-scrollbar relative">
        {children}
      </div>
    </div>
  );
};
