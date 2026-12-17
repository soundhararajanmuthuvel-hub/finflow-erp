import webpush from 'web-push';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../prisma/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Data directory for local VAPID fallback in development
const DATA_DIR = path.resolve(__dirname, '../../data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface StoredSubscription {
  id: string;
  companyId: string;
  userId: string;
  endpoint: string;
  keys: PushSubscriptionKeys;
  userAgent?: string;
  deviceType?: string;
  createdAt: string;
  updatedAt: string;
  failedAttempts: number;
}

export interface NotificationPreferences {
  userId: string;
  companyId: string;
  repaymentsDue: boolean;
  repaymentsOverdue: boolean;
  paymentReceived: boolean;
  investorReturns: boolean;
  partnerProfits: boolean;
  dealsCreated: boolean;
  financialApprovals: boolean;
  systemAlerts: boolean;
  webPushEnabled: boolean;
  updatedAt: string;
}

export interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: {
    url?: string;
    notificationId?: string;
    entityType?: string;
    entityId?: string;
    timestamp?: string;
  };
}

export class WebPushService {
  private static vapidKeys: { publicKey: string; privateKey: string };
  private static vapidSubject: string;
  private static isInitialized = false;

  static initialize() {
    if (this.isInitialized) return;

    let pubKey = process.env.VAPID_PUBLIC_KEY;
    let privKey = process.env.VAPID_PRIVATE_KEY;
    this.vapidSubject = process.env.VAPID_SUBJECT || 'mailto:support@msrsolutions.in';

    // If VAPID keys not present in env, generate or load from data directory for continuous persistence
    const VAPID_CACHE_FILE = path.join(DATA_DIR, 'vapid-keys.json');
    if (!pubKey || !privKey) {
      if (fs.existsSync(VAPID_CACHE_FILE)) {
        try {
          const cached = JSON.parse(fs.readFileSync(VAPID_CACHE_FILE, 'utf-8'));
          pubKey = cached.publicKey;
          privKey = cached.privateKey;
        } catch {
          // ignore error
        }
      }

      if (!pubKey || !privKey) {
        const generated = webpush.generateVAPIDKeys();
        pubKey = generated.publicKey;
        privKey = generated.privateKey;
        try {
          fs.writeFileSync(VAPID_CACHE_FILE, JSON.stringify(generated, null, 2), 'utf-8');
        } catch {
          // ignore error
        }
      }
    }

    this.vapidKeys = { publicKey: pubKey, privateKey: privKey };
    webpush.setVapidDetails(this.vapidSubject, this.vapidKeys.publicKey, this.vapidKeys.privateKey);
    this.isInitialized = true;
  }

  static getPublicKey(): string {
    this.initialize();
    return this.vapidKeys.publicKey;
  }

  // --- Subscriptions Storage (PostgreSQL via Prisma) ---
  private static mapDbSubscription(row: {
    id: string;
    companyId: string;
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): StoredSubscription {
    return {
      id: row.id,
      companyId: row.companyId,
      userId: row.userId,
      endpoint: row.endpoint,
      keys: { p256dh: row.p256dh, auth: row.auth },
      userAgent: row.userAgent ?? undefined,
      deviceType: 'Desktop',
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      failedAttempts: 0,
    };
  }

  static async registerSubscription(
    companyId: string,
    userId: string,
    subData: { endpoint: string; keys: PushSubscriptionKeys; userAgent?: string; deviceType?: string }
  ): Promise<StoredSubscription> {
    this.initialize();
    const record = await prisma.pushSubscription.upsert({
      where: { endpoint: subData.endpoint },
      update: {
        companyId,
        userId,
        p256dh: subData.keys.p256dh,
        auth: subData.keys.auth,
        userAgent: subData.userAgent ?? null,
      },
      create: {
        companyId,
        userId,
        endpoint: subData.endpoint,
        p256dh: subData.keys.p256dh,
        auth: subData.keys.auth,
        userAgent: subData.userAgent ?? null,
      },
    });
    return this.mapDbSubscription(record);
  }

  static async removeSubscription(companyId: string, userId: string, endpoint: string): Promise<boolean> {
    const res = await prisma.pushSubscription.deleteMany({
      where: { companyId, userId, endpoint },
    });
    return res.count > 0;
  }

  static async getSubscriptionsForUser(companyId: string, userId: string): Promise<StoredSubscription[]> {
    const rows = await prisma.pushSubscription.findMany({
      where: { companyId, userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.mapDbSubscription(r));
  }

  static async getSubscriptionsForCompany(companyId: string): Promise<StoredSubscription[]> {
    const rows = await prisma.pushSubscription.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.mapDbSubscription(r));
  }

  // --- Notification Preferences (PostgreSQL via Prisma) ---
  static async getUserPreferences(companyId: string, userId: string): Promise<NotificationPreferences> {
    const row = await prisma.notificationPreference.findUnique({
      where: { companyId_userId: { companyId, userId } },
    });

    if (row) {
      return {
        userId: row.userId,
        companyId: row.companyId,
        repaymentsDue: row.repaymentsDue,
        repaymentsOverdue: row.repaymentsOverdue,
        paymentReceived: true,
        investorReturns: true,
        partnerProfits: row.partnerProfitShare,
        dealsCreated: true,
        financialApprovals: true,
        systemAlerts: row.systemAlerts,
        webPushEnabled: row.webPushEnabled,
        updatedAt: row.updatedAt.toISOString(),
      };
    }

    return {
      userId,
      companyId,
      repaymentsDue: true,
      repaymentsOverdue: true,
      paymentReceived: true,
      investorReturns: true,
      partnerProfits: true,
      dealsCreated: true,
      financialApprovals: true,
      systemAlerts: true,
      webPushEnabled: true,
      updatedAt: new Date().toISOString(),
    };
  }

  static async updateUserPreferences(
    companyId: string,
    userId: string,
    partial: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const current = await this.getUserPreferences(companyId, userId);

    const nextWebPushEnabled = partial.webPushEnabled ?? current.webPushEnabled;
    const nextRepaymentsDue = partial.repaymentsDue ?? current.repaymentsDue;
    const nextRepaymentsOverdue = partial.repaymentsOverdue ?? current.repaymentsOverdue;
    const nextPartnerProfits = partial.partnerProfits ?? current.partnerProfits;
    const nextSystemAlerts = partial.systemAlerts ?? current.systemAlerts;

    const row = await prisma.notificationPreference.upsert({
      where: { companyId_userId: { companyId, userId } },
      update: {
        webPushEnabled: nextWebPushEnabled,
        repaymentsDue: nextRepaymentsDue,
        repaymentsOverdue: nextRepaymentsOverdue,
        partnerProfitShare: nextPartnerProfits,
        systemAlerts: nextSystemAlerts,
      },
      create: {
        companyId,
        userId,
        webPushEnabled: nextWebPushEnabled,
        repaymentsDue: nextRepaymentsDue,
        repaymentsOverdue: nextRepaymentsOverdue,
        partnerProfitShare: nextPartnerProfits,
        systemAlerts: nextSystemAlerts,
      },
    });

    return {
      ...current,
      ...partial,
      userId: row.userId,
      companyId: row.companyId,
      webPushEnabled: row.webPushEnabled,
      repaymentsDue: row.repaymentsDue,
      repaymentsOverdue: row.repaymentsOverdue,
      partnerProfits: row.partnerProfitShare,
      systemAlerts: row.systemAlerts,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // --- Push Delivery Engine ---
  static async sendPushToSubscription(
    sub: StoredSubscription,
    payload: PushPayload
  ): Promise<{ success: boolean; statusCode?: number; error?: string }> {
    this.initialize();

    const pushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
    };

    const sanitizedPayload = {
      title: payload.title,
      body: payload.body,
      icon: payload.icon || '/brand/pwa-192x192.png',
      badge: payload.badge || '/brand/pwa-192x192.png',
      tag: payload.tag || `finflow-${Date.now()}`,
      data: {
        url: payload.data?.url || '/',
        notificationId: payload.data?.notificationId,
        entityType: payload.data?.entityType,
        entityId: payload.data?.entityId,
        timestamp: payload.data?.timestamp || new Date().toISOString(),
      },
    };

    try {
      const res = await webpush.sendNotification(pushSub, JSON.stringify(sanitizedPayload));
      return { success: true, statusCode: res.statusCode };
    } catch (err: any) {
      const statusCode = err.statusCode;
      // If 404 or 410 (Subscription expired or unsubscribed), prune automatically
      if (statusCode === 404 || statusCode === 410) {
        console.log(`[WebPush] Removing expired push subscription: ${sub.endpoint.slice(0, 30)}...`);
        this.pruneDeadSubscription(sub.endpoint);
      }
      return { success: false, statusCode, error: err.message };
    }
  }

  private static async pruneDeadSubscription(endpoint: string) {
    try {
      await prisma.pushSubscription.deleteMany({ where: { endpoint } });
    } catch (err) {
      console.error('Failed to prune dead push subscription:', err);
    }
  }

  static async sendPushToUser(
    companyId: string,
    userId: string,
    payload: PushPayload,
    categoryKey?: keyof Omit<NotificationPreferences, 'userId' | 'companyId' | 'webPushEnabled' | 'updatedAt'>
  ): Promise<{ attempted: number; successful: number; failed: number }> {
    const prefs = await this.getUserPreferences(companyId, userId);
    if (!prefs.webPushEnabled) {
      return { attempted: 0, successful: 0, failed: 0 };
    }

    if (categoryKey && prefs[categoryKey] === false) {
      return { attempted: 0, successful: 0, failed: 0 };
    }

    const subs = await this.getSubscriptionsForUser(companyId, userId);
    let successful = 0;
    let failed = 0;

    for (const sub of subs) {
      const res = await this.sendPushToSubscription(sub, payload);
      if (res.success) successful++;
      else failed++;
    }

    return { attempted: subs.length, successful, failed };
  }

  static async broadcastPushToCompany(
    companyId: string,
    payload: PushPayload,
    categoryKey?: keyof Omit<NotificationPreferences, 'userId' | 'companyId' | 'webPushEnabled' | 'updatedAt'>
  ): Promise<{ attempted: number; successful: number; failed: number }> {
    const subs = await this.getSubscriptionsForCompany(companyId);
    let attempted = 0;
    let successful = 0;
    let failed = 0;

    // Group by user to check preferences once
    const userIds = [...new Set(subs.map((s) => s.userId))];

    for (const uid of userIds) {
      const prefs = await this.getUserPreferences(companyId, uid);
      if (!prefs.webPushEnabled) continue;
      if (categoryKey && prefs[categoryKey] === false) continue;

      const userSubs = subs.filter((s) => s.userId === uid);
      for (const sub of userSubs) {
        attempted++;
        const res = await this.sendPushToSubscription(sub, payload);
        if (res.success) successful++;
        else failed++;
      }
    }

    return { attempted, successful, failed };
  }

  static async sendTestPush(companyId: string, userId: string): Promise<{ success: boolean; subscriptionsCount: number }> {
    const subs = await this.getSubscriptionsForUser(companyId, userId);
    if (subs.length === 0) {
      return { success: false, subscriptionsCount: 0 };
    }

    const payload: PushPayload = {
      title: 'FinFlow ERP — Test Notification',
      body: 'Web push notifications are configured correctly and active on this device.',
      icon: '/brand/pwa-192x192.png',
      badge: '/brand/pwa-192x192.png',
      tag: `test-${Date.now()}`,
      data: {
        url: '/settings',
        entityType: 'SYSTEM_TEST',
        timestamp: new Date().toISOString(),
      },
    };

    let anySuccess = false;
    for (const sub of subs) {
      const res = await this.sendPushToSubscription(sub, payload);
      if (res.success) anySuccess = true;
    }

    return { success: anySuccess, subscriptionsCount: subs.length };
  }
}
