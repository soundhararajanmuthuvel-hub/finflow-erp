import cron, { ScheduledTask } from 'node-cron';
import prisma from '../prisma/client.js';
import { NotificationType } from '../types/enums.js';
import { NotificationService } from './notificationService.js';
import { roundMoney } from '../utils/decimal.js';

export interface SchedulerExecutionLog {
  id: string;
  timestamp: string;
  triggerType: 'CRON_SCHEDULED' | 'MANUAL_TRIGGER';
  companiesProcessed: number;
  remindersSent: number;
  overdueAlertsSent: number;
  errors: string[];
}

export class SchedulerService {
  private static cronTask: ScheduledTask | null = null;
  private static isRunning = false;

  private static async recordIdempotencyKey(
    key: string,
    companyId = 'global',
    scheduleId = 'unknown',
    reminderType = 'REMINDER',
    targetDate = new Date().toISOString().slice(0, 10)
  ): Promise<void> {
    try {
      await prisma.reminderIdempotency.upsert({
        where: { idempotencyKey: key },
        update: {},
        create: {
          idempotencyKey: key,
          companyId,
          scheduleId,
          reminderType,
          targetDate,
        },
      });
    } catch (err) {
      console.error('Failed to write reminder idempotency key:', err);
    }
  }

  private static async hasBeenSent(key: string): Promise<boolean> {
    try {
      const existing = await prisma.reminderIdempotency.findUnique({
        where: { idempotencyKey: key },
        select: { id: true },
      });
      return !!existing;
    } catch {
      return false;
    }
  }

  private static async logExecution(log: SchedulerExecutionLog): Promise<void> {
    try {
      await prisma.schedulerRun.create({
        data: {
          jobName: log.triggerType,
          status: log.errors.length > 0 ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED',
          startedAt: new Date(log.timestamp),
          completedAt: new Date(),
          processedCount: log.remindersSent + log.overdueAlertsSent,
          errorMessage: log.errors.length > 0 ? log.errors.join('; ') : null,
        },
      });
    } catch (err) {
      console.error('Failed to log scheduler execution:', err);
    }
  }

  static async getExecutionHistory(): Promise<SchedulerExecutionLog[]> {
    try {
      const runs = await prisma.schedulerRun.findMany({
        orderBy: { startedAt: 'desc' },
        take: 50,
      });
      return runs.map((r) => ({
        id: r.id,
        timestamp: r.startedAt.toISOString(),
        triggerType: (r.jobName === 'MANUAL_TRIGGER' ? 'MANUAL_TRIGGER' : 'CRON_SCHEDULED') as
          | 'CRON_SCHEDULED'
          | 'MANUAL_TRIGGER',
        companiesProcessed: 0,
        remindersSent: r.processedCount,
        overdueAlertsSent: 0,
        errors: r.errorMessage ? [r.errorMessage] : [],
      }));
    } catch {
      return [];
    }
  }

  /**
   * Run financial reminder scans across all companies or a specific company
   */
  static async runDailyFinancialReminderScan(
    targetCompanyId?: string,
    triggerType: 'CRON_SCHEDULED' | 'MANUAL_TRIGGER' = 'MANUAL_TRIGGER'
  ): Promise<SchedulerExecutionLog> {
    if (this.isRunning) {
      console.log('[SchedulerService] Scan already in progress, skipping concurrent run.');
      return {
        id: `skip_${Date.now()}`,
        timestamp: new Date().toISOString(),
        triggerType,
        companiesProcessed: 0,
        remindersSent: 0,
        overdueAlertsSent: 0,
        errors: ['Concurrent execution prevented'],
      };
    }

    this.isRunning = true;
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    // Tomorrow date range
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    let companiesProcessed = 0;
    let remindersSent = 0;
    let overdueAlertsSent = 0;
    const errors: string[] = [];

    try {
      // Find companies
      const companies = targetCompanyId
        ? [{ id: targetCompanyId }]
        : await prisma.company.findMany({ select: { id: true } });

      for (const comp of companies) {
        companiesProcessed++;
        const companyId = comp.id;

        try {
          // 1. REPAYMENTS DUE TOMORROW
          const dueTomorrowSchedules = await prisma.repaymentSchedule.findMany({
            where: {
              deal: { companyId },
              status: { in: ['DUE', 'PARTIALLY_PAID', 'UPCOMING'] },
              dueDate: {
                gte: new Date(`${tomorrowStr}T00:00:00.000Z`),
                lte: new Date(`${tomorrowStr}T23:59:59.999Z`),
              },
            },
            include: {
              deal: {
                include: {
                  client: { select: { fullName: true } },
                },
              },
            },
          });

          for (const sch of dueTomorrowSchedules) {
            const idempotencyKey = `REMINDER_DUE_TOMORROW_${sch.id}_${tomorrowStr}`;
            if (!(await this.hasBeenSent(idempotencyKey))) {
              const balanceAmt = roundMoney(sch.balanceAmount).toNumber();
              const clientName = sch.deal.client?.fullName || 'Client';

              await NotificationService.createNotification(
                companyId,
                NotificationType.REPAYMENT_DUE,
                'Repayment Due Tomorrow',
                `Installment #${sch.installmentNumber} of ₹${balanceAmt.toLocaleString('en-IN')} for Deal ${sch.deal.dealNumber} (${clientName}) is due tomorrow.`,
                'REPAYMENT_SCHEDULE',
                sch.id,
                '/repayments'
              );

              await this.recordIdempotencyKey(idempotencyKey, company.id, sched.id, 'DUE_TOMORROW', tomorrowStr);
              remindersSent++;
            }
          }

          // 2. REPAYMENTS OVERDUE
          const overdueSchedules = await prisma.repaymentSchedule.findMany({
            where: {
              deal: { companyId, status: { in: ['ACTIVE', 'OVERDUE'] } },
              status: { in: ['OVERDUE', 'DUE', 'PARTIALLY_PAID'] },
              dueDate: {
                lt: new Date(`${todayStr}T00:00:00.000Z`),
              },
            },
            include: {
              deal: {
                include: {
                  client: { select: { fullName: true } },
                },
              },
            },
            take: 100,
          });

          for (const sch of overdueSchedules) {
            const idempotencyKey = `ALERT_OVERDUE_${sch.id}_${todayStr}`;
            if (!(await this.hasBeenSent(idempotencyKey))) {
              const balanceAmt = roundMoney(sch.balanceAmount).toNumber();
              const daysOverdue = Math.max(
                1,
                Math.floor((now.getTime() - new Date(sch.dueDate).getTime()) / (1000 * 60 * 60 * 24))
              );
              const clientName = sch.deal.client?.fullName || 'Client';

              await NotificationService.createNotification(
                companyId,
                NotificationType.REPAYMENT_OVERDUE,
                'Repayment Overdue Alert',
                `Installment #${sch.installmentNumber} of ₹${balanceAmt.toLocaleString('en-IN')} (${clientName}, Deal ${sch.deal.dealNumber}) is overdue by ${daysOverdue} days.`,
                'REPAYMENT_SCHEDULE',
                sch.id,
                '/repayments'
              );

              await this.recordIdempotencyKey(idempotencyKey, company.id, sched.id, 'DUE_TOMORROW', tomorrowStr);
              overdueAlertsSent++;
            }
          }
        } catch (compErr: any) {
          errors.push(`Company ${companyId}: ${compErr.message}`);
        }
      }
    } catch (globalErr: any) {
      errors.push(`Global: ${globalErr.message}`);
    } finally {
      this.isRunning = false;
    }

    const log: SchedulerExecutionLog = {
      id: `exec_${Date.now()}`,
      timestamp: now.toISOString(),
      triggerType,
      companiesProcessed,
      remindersSent,
      overdueAlertsSent,
      errors,
    };

    await this.logExecution(log);
    console.log(
      `[SchedulerService] Scan completed (${triggerType}): ${companiesProcessed} companies, ${remindersSent} due reminders, ${overdueAlertsSent} overdue alerts.`
    );
    return log;
  }

  /**
   * Initialize cron job scheduler on server startup
   */
  static initScheduler() {
    if (this.cronTask) {
      console.log('[SchedulerService] Scheduler already initialized.');
      return;
    }

    // Run every day at 08:00 AM server time (0 8 * * *)
    const cronSchedule = process.env.REMINDER_CRON_SCHEDULE || '0 8 * * *';
    console.log(`[SchedulerService] Initializing Financial Reminders Cron (${cronSchedule})...`);

    this.cronTask = cron.schedule(cronSchedule, async () => {
      console.log('[SchedulerService] Executing scheduled daily financial reminders...');
      await this.runDailyFinancialReminderScan(undefined, 'CRON_SCHEDULED');
    });
  }

  static stopScheduler() {
    if (this.cronTask) {
      this.cronTask.stop();
      this.cronTask = null;
      console.log('[SchedulerService] Financial Reminders Cron stopped.');
    }
  }
}
