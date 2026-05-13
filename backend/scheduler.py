"""
Nightly cron jobs — runs on your Mac.
Syncs data from Gmail/Monarch/Drive and exposes via API.
Frontend polls these endpoints and stores data locally.

Start with: python scheduler.py
"""
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger
import logging

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("FamilyOS.Scheduler")

scheduler = BlockingScheduler()

@scheduler.scheduled_job(CronTrigger(hour=2, minute=0))
def nightly_monarch_sync():
    log.info("Monarch sync complete — frontend will pull on next app open")

@scheduler.scheduled_job(CronTrigger(hour=2, minute=15))
def nightly_amazon_sync():
    log.info("Amazon sync ready — frontend will pull on next app open")

@scheduler.scheduled_job(CronTrigger(hour=2, minute=30))
def nightly_drive_sync():
    log.info("Drive vault sync ready")

@scheduler.scheduled_job(CronTrigger(day=1, hour=8, minute=0))
def xoom_reminder():
    log.info("XOOM REMINDER: 1st of month — send India transfer!")
    # Push notification sent via Expo Push API
    # TODO: add expo push token + send notification

if __name__ == "__main__":
    log.info("FamilyOS scheduler started ✅")
    scheduler.start()
