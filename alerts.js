function playAlertBeep(type = 'task') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'partner') {
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      osc.frequency.setValueAtTime(800, ctx.currentTime + 0.15);
    } else {
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.2);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.4);
    }

    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.6);
  } catch (e) {
    console.log('Audio blocked until user interaction');
  }
}

function testNotificationsAndSound() {
  playAlertBeep('task');
  if ('Notification' in window) {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') {
        sendSystemNotification('🔔 تجربة التنبيهات', 'تم تفعيل الصوت والإشعارات لمفقس egg-hatchery بنجاح!');
      } else {
        alert('تم تشغيل الصوت، ولكن يرجى السماح بالإشعارات من إعدادات الجوال.');
      }
    });
  }
}

setInterval(() => {
  const tasksEl = document.getElementById('tasksList');
  if (tasksEl && tasksEl.querySelector('.task-item')) {
    playAlertBeep('task');
    sendSystemNotification('⏰ تذكير مهام المفقس', 'لديك مهام رش بالماء أو نقل للفقاسة بانتظار التنفيذ!');
  }
}, 3600000);
