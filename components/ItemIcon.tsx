
import React from 'react';
import { BlockType, Item, ItemType } from '../types';
import { BLOCK_COLORS } from '../constants';

interface ItemIconProps {
    item: Item;
    size?: number;
    className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = React.memo(({ item, size = 24, className = '' }) => {
    const color = BLOCK_COLORS[item.id as number] || '#888';

    // Helper constants
    const woodHandleColor = '#5d4037';
    const stoneColor = '#455a64';

    // --- 1. SPECIFIC BLOCK ICONS (Custom SVGs) ---

    // Grass Block (Dirt base + Green irregular top)
    if (item.id === BlockType.GRASS) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                {/* Dirt Base */}
                <rect width="24" height="24" fill="#5d4037" />
                {/* Dirt Specs */}
                <rect x="4" y="14" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                <rect x="18" y="18" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                <rect x="10" y="20" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                {/* Grass Top with overhangs */}
                <path d="M0 0 H24 V6 L22 9 L20 6 L18 8 L14 5 L10 8 L6 5 L2 8 L0 6 Z" fill="#2e7d32" />
                <rect x="0" y="0" width="24" height="2" fill="#4caf50" fillOpacity="0.2" />
            </svg>
        );
    }

    // Dirt Block (Speckled)
    if (item.id === BlockType.DIRT) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                <rect width="24" height="24" fill="#5d4037" />
                <rect x="2" y="2" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                <rect x="8" y="5" width="4" height="4" fill="rgba(0,0,0,0.2)" />
                <rect x="18" y="3" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                <rect x="4" y="14" width="2" height="2" fill="rgba(0,0,0,0.2)" />
                <rect x="16" y="16" width="4" height="4" fill="rgba(0,0,0,0.2)" />
                <rect x="10" y="20" width="2" height="2" fill="rgba(0,0,0,0.2)" />
            </svg>
        );
    }

    // Stone & Ores (Base texture + Colored bits)
    const isOre = item.id === BlockType.COAL_ORE || item.id === BlockType.IRON_ORE || item.id === BlockType.GOLD_ORE || item.id === BlockType.MITHRIL_ORE || item.id === BlockType.ADAMANTITE_ORE || item.id === BlockType.STONE;

    if (isOre) {
        let speckColor = 'rgba(0,0,0,0.2)'; // Default stone texture
        if (item.id === BlockType.COAL_ORE) speckColor = '#212121';
        if (item.id === BlockType.IRON_ORE) speckColor = '#d7ccc8';
        if (item.id === BlockType.GOLD_ORE) speckColor = '#ffeb3b';
        if (item.id === BlockType.MITHRIL_ORE) speckColor = '#00e5ff';
        if (item.id === BlockType.ADAMANTITE_ORE) speckColor = '#e040fb';

        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                <rect width="24" height="24" fill={stoneColor} />
                {/* Shadow/Highlight bevel */}
                <path d="M0 24 L0 0 L24 0" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
                <path d="M0 24 L24 24 L24 0" fill="none" stroke="rgba(0,0,0,0.2)" strokeWidth="2" />

                {/* Ore Chunks */}
                <rect x="4" y="4" width="6" height="6" fill={speckColor} />
                <rect x="14" y="12" width="6" height="6" fill={speckColor} />
                <rect x="16" y="4" width="2" height="2" fill={speckColor} />
                <rect x="6" y="16" width="3" height="3" fill={speckColor} />

                {/* Shine for gems */}
                {(item.id === BlockType.GOLD_ORE || item.id === BlockType.MITHRIL_ORE || item.id === BlockType.ADAMANTITE_ORE) && (
                    <rect x="5" y="5" width="2" height="2" fill="white" fillOpacity="0.7" />
                )}
            </svg>
        );
    }

    // Wood Planks (Horizontal Boards)
    if (item.id === BlockType.PLANKS) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                <rect width="24" height="24" fill="#a1887f" />
                {/* Board dividers */}
                <rect x="0" y="7" width="24" height="1" fill="rgba(0,0,0,0.3)" />
                <rect x="0" y="15" width="24" height="1" fill="rgba(0,0,0,0.3)" />
                {/* Nail holes / Grain */}
                <rect x="2" y="2" width="1" height="1" fill="rgba(0,0,0,0.1)" />
                <rect x="20" y="10" width="1" height="1" fill="rgba(0,0,0,0.1)" />
                <rect x="4" y="19" width="1" height="1" fill="rgba(0,0,0,0.1)" />
                {/* Border */}
                <rect width="24" height="24" fill="none" stroke="#5d4037" strokeWidth="2" />
            </svg>
        );
    }

    // Logs (Bark texture)
    if (item.id === BlockType.OAK_LOG || item.id === BlockType.PINE_LOG || item.id === BlockType.BEECH_LOG) {
        const logColor = BLOCK_COLORS[item.id] || '#4e342e';
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                <rect width="24" height="24" fill={logColor} />
                {/* Vertical Bark Lines */}
                <rect x="4" y="0" width="2" height="24" fill="rgba(0,0,0,0.2)" />
                <rect x="10" y="0" width="2" height="24" fill="rgba(0,0,0,0.2)" />
                <rect x="18" y="0" width="2" height="24" fill="rgba(0,0,0,0.2)" />
                {/* Top/Bottom Cap hints */}
                <rect x="0" y="0" width="24" height="2" fill="rgba(0,0,0,0.3)" />
                <rect x="0" y="22" width="24" height="2" fill="rgba(0,0,0,0.3)" />
            </svg>
        );
    }

    // Leaves (Bushy)
    if (item.id === BlockType.OAK_LEAVES || item.id === BlockType.PINE_LEAVES || item.id === BlockType.BEECH_LEAVES) {
        const leafColor = BLOCK_COLORS[item.id] || '#2e7d32';
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className} shapeRendering="crispEdges">
                <rect width="24" height="24" fill="none" />
                {/* Center mass */}
                <rect x="4" y="4" width="16" height="16" fill={leafColor} />
                {/* Edges to make it look rough */}
                <rect x="2" y="6" width="2" height="12" fill={leafColor} />
                <rect x="20" y="6" width="2" height="12" fill={leafColor} />
                <rect x="6" y="2" width="12" height="2" fill={leafColor} />
                <rect x="6" y="20" width="12" height="2" fill={leafColor} />
                {/* Detail dots */}
                <rect x="8" y="8" width="2" height="2" fill="rgba(255,255,255,0.2)" />
                <rect x="14" y="14" width="2" height="2" fill="rgba(0,0,0,0.2)" />
            </svg>
        );
    }

    // Torch (Detailed)
    if (item.id === BlockType.TORCH) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                {/* Stick */}
                <rect x="10" y="10" width="4" height="10" fill="#5d4037" />
                <rect x="10" y="10" width="1" height="10" fill="rgba(0,0,0,0.2)" />
                {/* Coal/Ash top */}
                <rect x="9" y="8" width="6" height="2" fill="#212121" />
                {/* Flame Core */}
                <circle cx="12" cy="6" r="4" fill="#ff5722" />
                {/* Inner Flame */}
                <circle cx="12" cy="7" r="2" fill="#ffeb3b" />
            </svg>
        );
    }

    // Workbench
    if (item.id === BlockType.WORKBENCH) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                {/* Table Top */}
                <rect x="2" y="8" width="20" height="4" fill="#5d4037" stroke="black" strokeWidth="0.5" />
                {/* Legs */}
                <rect x="4" y="12" width="3" height="10" fill="#4e342e" />
                <rect x="17" y="12" width="3" height="10" fill="#4e342e" />
                {/* Support Beam */}
                <rect x="7" y="16" width="10" height="2" fill="#3e2723" />
                {/* Tool on top (Hammer head) */}
                <rect x="6" y="4" width="6" height="3" fill="#757575" />
                <rect x="8" y="6" width="2" height="3" fill="#3e2723" />
            </svg>
        );
    }

    // Table
    if (item.id === BlockType.TABLE) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                {/* Table Top */}
                <rect x="2" y="8" width="20" height="3" fill="#6d4c41" />
                <rect x="2" y="11" width="20" height="1" fill="#3e2723" />
                {/* Legs */}
                <rect x="4" y="11" width="2" height="11" fill="#5d4037" />
                <rect x="18" y="11" width="2" height="11" fill="#5d4037" />
                {/* Cloth/Detail */}
                <rect x="8" y="8" width="8" height="1" fill="#d7ccc8" />
            </svg>
        );
    }

    // Alchemy Table
    if (item.id === BlockType.ALCHEMY_TABLE) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                {/* Base */}
                <rect x="2" y="12" width="20" height="10" fill="#512da8" />
                {/* Cloth */}
                <path d="M2 12 H22 L20 16 H4 Z" fill="#311b92" />
                {/* Bottle 1 */}
                <rect x="6" y="6" width="4" height="6" fill="#00e5ff" opacity="0.8" />
                <rect x="7" y="4" width="2" height="2" fill="#fff" />
                {/* Bottle 2 */}
                <rect x="14" y="8" width="4" height="4" fill="#76ff03" opacity="0.8" />
                <rect x="15" y="6" width="2" height="2" fill="#fff" />
            </svg>
        );
    }

    // Chair
    if (item.id === BlockType.CHAIR) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                {/* Backrest */}
                <rect x="6" y="2" width="3" height="12" fill="#5d4037" />
                <rect x="6" y="4" width="3" height="2" fill="#3e2723" />
                <rect x="6" y="8" width="3" height="2" fill="#3e2723" />
                {/* Seat */}
                <rect x="6" y="12" width="10" height="2" fill="#8d6e63" />
                {/* Legs */}
                <rect x="6" y="14" width="2" height="8" fill="#5d4037" />
                <rect x="14" y="14" width="2" height="8" fill="#5d4037" />
            </svg>
        );
    }

    // --- 2. FALLBACK FOR OTHER BLOCKS ---
    if (item.type === ItemType.BLOCK || (item.placeable && item.type === ItemType.FURNITURE && item.id !== BlockType.CHEST && item.id !== BlockType.SAPLING && item.id !== BlockType.GLOW_TULIP)) {
        return (
            <div
                className={`relative shadow-sm ${className}`}
                style={{
                    width: size,
                    height: size,
                    backgroundColor: color,
                    borderTop: '2px solid rgba(255,255,255,0.3)',
                    borderLeft: '2px solid rgba(255,255,255,0.3)',
                    borderBottom: '2px solid rgba(0,0,0,0.3)',
                    borderRight: '2px solid rgba(0,0,0,0.3)',
                }}
            >
            </div>
        );
    }

    // --- 3. TOOLS & WEAPONS ---

    if (item.toolType === 'pickaxe') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
                <path d="M4 20L10 14" stroke={woodHandleColor} strokeWidth="3" strokeLinecap="round" />
                <path d="M7 11C7 11 4 8 4 5C4 2 11 2 13 4L17 8L19 10C21 12 21 19 18 19C15 19 12 16 12 16" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        );
    }

    if (item.toolType === 'axe') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
                <path d="M4 20L12 12" stroke={woodHandleColor} strokeWidth="3" strokeLinecap="round" />
                <path d="M10 14L16 8L20 9C21 10 21 14 18 17L14 17L10 14Z" fill={color} stroke="black" strokeWidth="1" />
                <path d="M16 8L13 5" stroke={color} strokeWidth="3" />
            </svg>
        );
    }

    if (item.toolType === 'sword') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={{ transform: 'rotate(45deg)' }}>
                <path d="M12 21L12 16" stroke={woodHandleColor} strokeWidth="3" strokeLinecap="round" />
                <path d="M9 16L15 16" stroke="#444" strokeWidth="3" strokeLinecap="round" />
                <path d="M12 16L12 4L10 6M12 4L14 6" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        );
    }

    if (item.id === BlockType.BOW) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
                <path d="M6 4C14 4 18 8 18 12C18 16 14 20 6 20" stroke="#5d4037" strokeWidth="2" strokeLinecap="round" />
                <path d="M6 4L6 20" stroke="#eee" strokeWidth="1" strokeDasharray="2 1" />
            </svg>
        );
    }

    // --- 4. ARMOR ---

    if (item.armorSlot === 'head') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke="black" strokeWidth="1" className={className}>
                <path d="M5 10V14C5 14 5 19 12 19C19 19 19 14 19 14V10C19 6 16 3 12 3C8 3 5 6 5 10Z" />
                <path d="M12 3V10" stroke="rgba(0,0,0,0.3)" />
            </svg>
        );
    }

    if (item.armorSlot === 'body') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke="black" strokeWidth="1" className={className}>
                <path d="M4 6L8 4L12 5L16 4L20 6V18C20 18 18 21 12 21C6 21 4 18 4 18V6Z" />
            </svg>
        );
    }

    if (item.armorSlot === 'legs') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke="black" strokeWidth="1" className={className}>
                <path d="M7 4H17V10L16 20H13V12H11V20H8L7 10V4Z" />
            </svg>
        );
    }

    // --- 5. MISC (Potions, Mats, Furniture) ---

    if (item.type === ItemType.CONSUMABLE && item.id >= 400) {
        let liquidColor = '#f00';
        if (item.id === BlockType.POTION_SPEED) liquidColor = '#00ff00';
        if (item.id === BlockType.POTION_LIGHT) liquidColor = '#00e5ff';

        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                <path d="M10 2H14V6L18 10V18C18 20 16 22 12 22C8 22 6 20 6 18V10L10 6V2Z" fill="white" fillOpacity="0.2" stroke="white" strokeWidth="1.5" />
                <path d="M10 8L14 8L17 11V18C17 19 16 20 12 20C8 20 7 19 7 18V11L10 8Z" fill={liquidColor} />
            </svg>
        );
    }

    if (item.type === ItemType.MATERIAL) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                <path d="M12 4L18 8L16 18L8 20L4 12L7 5Z" fill={color} stroke="black" strokeWidth="1" strokeLinejoin="round" />
                <path d="M8 10L14 12L12 16" fill="rgba(255,255,255,0.2)" />
            </svg>
        );
    }

    if (item.id === BlockType.SAPLING || item.id === BlockType.GLOW_TULIP) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
                <path d="M12 20V10" stroke="#4caf50" strokeWidth="2" />
                <circle cx="12" cy="8" r="4" fill={color} />
                <path d="M12 14L16 10M12 16L8 12" stroke="#4caf50" strokeWidth="2" />
            </svg>
        );
    }

    if (item.id === BlockType.CHEST) {
        return (
            <div className={className} style={{ width: size, height: size * 0.8, marginTop: size * 0.2, background: color, border: '1px solid #3e2723', borderRadius: 2 }}>
                <div className="w-full h-1/3 bg-[#a1887f] border-b border-black/30"></div>
                <div className="mx-auto w-1/4 h-1/3 bg-yellow-500 mt-[-2px] border border-black/20"></div>
            </div>
        )
    }

    // Final fallback
    return (
        <div
            className={`${className} border border-black/20`}
            style={{ width: size, height: size, backgroundColor: color, borderRadius: 2 }}
        />
    );
});
