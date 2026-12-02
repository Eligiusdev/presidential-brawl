import { STAGES_DATA } from '../data/stages';
import { stageArtUrl } from '../engine/stageAtmosphere';
import type { CampaignState, GameConfig, PresidentData } from '../types/game';
import { CampaignBracket } from './CampaignBracket';
import { FighterPreview } from './FighterPreview';
import { FighterName } from './FighterName';
import './CampaignFightIntro.css';

export function CampaignFightIntro({ campaign, roster, video }: {
  campaign: CampaignState; roster: PresidentData[]; video: GameConfig['video'];
}) {
  const stage = STAGES_DATA[campaign.round % STAGES_DATA.length] ?? STAGES_DATA[0];
  const hero = roster[campaign.hero] ?? roster[0];
  const rival = roster[campaign.ladder[campaign.round]] ?? roster[0];
  const lastRound = campaign.round === 6;
  const time = video.stageTime === 'night' ? 'night' : 'day';
  return <section aria-label="Presentación de Cumbre Mundial" className="campaign-fight-intro apex-overlay"
    style={{ backgroundImage: `linear-gradient(180deg,#091326aa,#0c1425d9),url("${stageArtUrl(stage.id, time)}")` }}>
    <header>
      <strong>{lastRound ? '★ Gran Final Mundial ★' : `Ronda ${campaign.round + 1} de 7`}</strong>
      <span>{stage.name} · {stage.country}</span>
    </header>
    <div className="campaign-fight-bracket"><CampaignBracket campaign={campaign} roster={roster} state="active" /></div>
    <div className="campaign-fight-duel">
      <div className="campaign-fight-fighter">
        <FighterPreview president={hero} selected large />
        <b><FighterName fighter={hero} /></b>
      </div>
      <strong className="campaign-fight-vs">VS</strong>
      <div className="campaign-fight-fighter campaign-fight-rival">
        <FighterPreview president={rival} selected large />
        <b>{lastRound ? 'LÍDER SUPREMO · ' : ''}<FighterName fighter={rival} /></b>
      </div>
    </div>
    <footer>
      <p>«{rival.taunt}»</p>
      <span>Puntuación acumulada: {campaign.score}{campaign.lastRoundScore > 0 && ` (+${campaign.lastRoundScore} última ronda)`}</span>
    </footer>
  </section>;
}
