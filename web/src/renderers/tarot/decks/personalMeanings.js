export const PERSONAL_KEY = 'horosa.tarot.personalMeanings';

export function loadPersonalMeanings(){
	try {
		const raw = typeof window !== 'undefined' ? localStorage.getItem(PERSONAL_KEY) : null;
		const obj = raw ? JSON.parse(raw) : {};
		return obj && typeof obj === 'object' ? obj : {};
	} catch {
		return {};
	}
}

export function personalMeaningOf(sid){
	const all = loadPersonalMeanings();
	return (sid && all[sid]) || '';
}

export function savePersonalMeaning(sid, text){
	if(!sid){ return false; }
	const all = loadPersonalMeanings();
	const t = `${text || ''}`.trim();
	if(t){ all[sid] = t.slice(0, 500); }
	else{ delete all[sid]; }
	try {
		if (typeof window !== 'undefined') {
			localStorage.setItem(PERSONAL_KEY, JSON.stringify(all));
			return true;
		}
	} catch {
		return false;
	}
	return false;
}
