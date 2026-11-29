export type DocumentType = 'STRUK_RESMI' | 'NOTA_MANUAL' | 'TANPA_NOTA_WARUNG';

export type AuditStatus =
  | 'WAJAR'
  | 'PERLU_KLARIFIKASI'
  | 'TIDAK_WAJAR'
  | 'PENDING_APPROVAL'
  | 'WAJAR_DENGAN_CATATAN'
  | 'DISETUJUI_ATASAN';

export type CheckStatus = 'OK' | 'WARNING' | 'ERROR';

export type AuditInputMode = 'UPLOAD' | 'BPKK_WARUNG';

export type UserRole = 'admin' | 'atasan';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  isEnvAccount?: boolean;
  isDemoSandbox?: boolean;
}

export interface TeamMemberAccount {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuditCheckItem {
  aspect: string;
  status: CheckStatus;
  detail: string;
}

export interface AuditPolicyConfig {
  generalCap: number;
  noReceiptCap: number;
  monthlyBudget: number;
  monthlyNoReceiptMaxPercent: number;
}

export interface BpkkDraftInput {
  warungName: string;
  description: string;
  claimedAmount: number;
  requesterName: string;
}

export interface BpkkVoucherData extends BpkkDraftInput {
  voucherNumber: string;
  createdAt: string;
}

export interface AmountCorrection {
  originalAmount: number;
  correctedAmount: number;
  reason: string;
  correctedAt: string;
}

export interface AuditResult {
  documentType: DocumentType;
  status: AuditStatus;
  originalStatus?: Exclude<AuditStatus, 'WAJAR_DENGAN_CATATAN' | 'DISETUJUI_ATASAN'>;
  score: number;
  summary: string;
  merchantName: string;
  transactionDate: string;
  totalAmount: number;
  checks: AuditCheckItem[];
  bpkkVoucher?: BpkkVoucherData;
  amountCorrection?: AmountCorrection;
  manualClarification?: {
    note: string;
    verifiedAt: string;
  };
  supervisorApproval?: {
    approverName: string;
    approverUid?: string;
    note?: string;
    approvedAt: string;
  };
}

export interface AuditHistoryItem {
  id: string;
  ownerUid?: string;
  ownerName?: string;
  ownerUsername?: string;
  auditedAt: string;
  fieldContext: string;
  policy: AuditPolicyConfig;
  imagePreview?: string;
  fileName: string;
  result: AuditResult;
}
