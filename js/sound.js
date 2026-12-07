// ============================================================
// 音效管理器 - 使用 Web Audio API 合成游戏音效
// 无需任何音频文件，全部程序化生成
// ============================================================
class SoundManager {
    constructor() {
        this.ctx = null;
        this.enabled = true; // 由 app.js 根据设置同步
    }

    // 懒加载 AudioContext（需要用户手势后才能创建/恢复）
    ensure() {
        if (!this.enabled) return false;
        if (!this.ctx) {
            try {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return false;
                this.ctx = new AC();
            } catch (e) {
                return false;
            }
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return true;
    }

    // 播放一个音符：freq 频率，delay 延迟(秒)，dur 时长(秒)
    tone(freq, delay, dur, type = 'sine', volume = 0.15) {
        if (!this.ensure()) return;
        try {
            const t0 = this.ctx.currentTime + delay;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0);
            // 音量包络：快速起音 + 平滑衰减
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t0);
            osc.stop(t0 + dur + 0.05);
        } catch (e) { /* 音频失败不影响游戏 */ }
    }

    // 轻点音效
    playClick() {
        this.tone(700, 0, 0.06, 'triangle', 0.07);
    }

    // 打中怪兽：上行两连音
    playCorrect() {
        this.tone(523.25, 0, 0.12, 'sine', 0.14);      // C5
        this.tone(783.99, 0.1, 0.18, 'sine', 0.14);    // G5
    }

    // 答错：温柔的低音提示（不要太刺耳）
    playWrong() {
        this.tone(220, 0, 0.22, 'sawtooth', 0.07);
        this.tone(174.61, 0.14, 0.28, 'sawtooth', 0.06); // F3
    }

    // 消灭怪兽：胜利号角
    playDefeat() {
        this.tone(523.25, 0, 0.14, 'square', 0.09);     // C5
        this.tone(659.25, 0.13, 0.14, 'square', 0.09);  // E5
        this.tone(783.99, 0.26, 0.14, 'square', 0.09);  // G5
        this.tone(1046.5, 0.39, 0.4, 'square', 0.1);    // C6
    }

    // 获得成就：闪亮琶音
    playAchievement() {
        this.tone(880, 0, 0.1, 'sine', 0.1);       // A5
        this.tone(1108.7, 0.09, 0.1, 'sine', 0.1); // C#6
        this.tone(1318.5, 0.18, 0.1, 'sine', 0.1); // E6
        this.tone(1760, 0.27, 0.3, 'sine', 0.11);  // A6
    }

    // 捕获怪兽：轻快泡泡音
    playPop() {
        this.tone(400, 0, 0.07, 'sine', 0.1);
        this.tone(620, 0.07, 0.1, 'sine', 0.1);
    }

    // 复习全部完成：欢快旋律
    playFinish() {
        this.tone(523.25, 0, 0.12, 'sine', 0.12);
        this.tone(659.25, 0.12, 0.12, 'sine', 0.12);
        this.tone(783.99, 0.24, 0.12, 'sine', 0.12);
        this.tone(1046.5, 0.36, 0.3, 'sine', 0.13);
        this.tone(783.99, 0.5, 0.12, 'sine', 0.1);
        this.tone(1046.5, 0.62, 0.45, 'sine', 0.13);
    }
}
