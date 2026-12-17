import type { FireBlazeNumber, PocketNumber } from '../engine/types';
import { getNumberColumn, getNumberDozen, getPocketColor, isZeroPocket } from '../engine/wheelLayout';

/**
 * Optional Spanish live-dealer voice announcer powered by Web Speech API.
 * Gracefully degrades to no-op when unsupported or muted.
 */
export class CroupierVoice {
  private enabled = false;
  private muted = false;

  get isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) this.cancel();
  }

  setMuted(value: boolean): void {
    this.muted = value;
    if (value) this.cancel();
  }

  private speak(text: string): void {
    if (!this.enabled || this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-MX';
      utter.rate = 1.04;
      utter.pitch = 1.05;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore browser speech synthesis errors
    }
  }

  announceBetsClosed(): void {
    this.speak('Se cierran las apuestas. Mucha suerte.');
  }

  announceFireBlaze(numbers: readonly FireBlazeNumber[]): void {
    if (numbers.length === 0) return;
    const labels = numbers.map((n) => (n.number === '00' ? 'doble cero' : String(n.number)));
    const joined =
      labels.length > 1
        ? `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`
        : labels[0];
    this.speak(`${joined} son nuestros números en llamas.`);
  }

  announceWinner(pocket: PocketNumber): void {
    if (isZeroPocket(pocket)) {
      const label = pocket === '00' ? 'Doble cero verde' : 'Cero verde';
      this.speak(`${label} es el ganador.`);
      return;
    }
    const color = getPocketColor(pocket) === 'red' ? 'rojo' : 'negro';
    const parity = (pocket as number) % 2 === 0 ? 'par' : 'impar';
    const range = (pocket as number) <= 18 ? 'bajo' : 'alto';
    const dozen = getNumberDozen(pocket);
    const col = getNumberColumn(pocket);
    const dozenLabel = dozen === 1 ? 'primera' : dozen === 2 ? 'segunda' : 'tercera';
    const colLabel = col === 1 ? 'primera' : col === 2 ? 'segunda' : 'tercera';
    this.speak(
      `${pocket} ${color} es el ganador, ${range} ${parity}, ${colLabel} columna y ${dozenLabel} docena.`,
    );
  }

  cancel(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }
}
