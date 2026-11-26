import { useEffect, useState } from 'react';
import { CirclePlay, ExternalLink } from 'lucide-react';
import { exerciseVideoLinks, fetchMuscleWikiVideos, youtubeSearchUrl, type VideoLink } from '../lib/videoProvider';
import type { VideoSearch } from '../data/routine';

export function ExerciseVideos({ nameEn }: { nameEn: string }) {
  const [extra, setExtra] = useState<VideoLink[]>([]);
  useEffect(() => {
    let alive = true;
    setExtra([]);
    fetchMuscleWikiVideos(nameEn).then((v) => alive && setExtra(v));
    return () => {
      alive = false;
    };
  }, [nameEn]);

  const links = [...exerciseVideoLinks(nameEn), ...extra];
  return (
    <div className="video-row">
      {links.map((l) => (
        <a key={l.url} className="btn" href={l.url} target="_blank" rel="noopener noreferrer">
          {l.source === 'youtube' ? <CirclePlay size={18} /> : <ExternalLink size={16} />}
          {l.source === 'youtube' ? 'Ver video' : l.source === 'musclewiki' ? 'MuscleWiki' : l.label}
        </a>
      ))}
    </div>
  );
}

export function SwimVideos({ videos }: { videos?: VideoSearch[] }) {
  if (!videos?.length) return null;
  return (
    <div className="video-row inline">
      {videos.map((v) => (
        <a key={v.query} className="btn btn-sm" href={youtubeSearchUrl(v.query)} target="_blank" rel="noopener noreferrer">
          <CirclePlay size={16} /> {v.label}
        </a>
      ))}
    </div>
  );
}
