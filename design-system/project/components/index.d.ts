import type * as React from 'react';
export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className'> { variant?: 'primary' | 'secondary' | 'destructive'; block?: boolean; className?: string }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> { label: string; help?: string; error?: string; className?: string }
export declare function TextField(props: TextFieldProps): React.ReactElement;
export type SlotStatus = 'open' | 'assigned' | 'checked-in' | 'no-show' | 'cancelled' | 'locked';
export interface StatusBadgeProps { status: SlotStatus; label?: string; className?: string }
export declare function StatusBadge(props: StatusBadgeProps): React.ReactElement;
export interface SlotCardAction { label: string; onClick: () => void; disabled?: boolean; variant?: 'primary' | 'secondary' | 'destructive'; ariaLabel?: string }
export interface SlotCardPlace { text: string; mapHref?: string; mapLabel?: string; mapAria?: string }
export interface SlotCardProps { variant?: 'solid' | 'glass'; name: string; when: string; room?: string; place?: SlotCardPlace; slotsLeft?: number; truncateRoom?: boolean; status?: SlotStatus; statusLabel?: string; onClaim?: () => void; actions?: readonly SlotCardAction[]; courseCode?: string; courseTone?: number; children?: React.ReactNode; className?: string }
export declare function SlotCard(props: SlotCardProps): React.ReactElement;
export interface WarningBannerProps { children: React.ReactNode; checked: boolean; onChange: React.ChangeEventHandler<HTMLInputElement>; onConfirm?: () => void; confirmLabel?: string; actionLabel?: string; id?: string; className?: string }
export declare function WarningBanner(props: WarningBannerProps): React.ReactElement;
export interface CheckInCodeProps { isaName: string; code: string; secondsLeft?: number; totalSeconds?: number; label?: string; digitsLabel?: string; timeText?: string; children?: React.ReactNode; className?: string }
export declare function CheckInCode(props: CheckInCodeProps): React.ReactElement;
export interface GlassSurfaceProps extends Omit<React.HTMLAttributes<HTMLElement>, 'className'> { as?: keyof JSX.IntrinsicElements; strength?: 'regular' | 'strong'; className?: string; children?: React.ReactNode }
export declare function GlassSurface(props: GlassSurfaceProps): React.ReactElement;
export interface NavBarProps { title: string; actionLabel?: string; onAction?: () => void; className?: string }
export declare function NavBar(props: NavBarProps): React.ReactElement;
declare global { interface Window { Scheduler: { GlassSurface: typeof GlassSurface; NavBar: typeof NavBar; Button: typeof Button; TextField: typeof TextField; StatusBadge: typeof StatusBadge; SlotCard: typeof SlotCard; WarningBanner: typeof WarningBanner; CheckInCode: typeof CheckInCode } } }
