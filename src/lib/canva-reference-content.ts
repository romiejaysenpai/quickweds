import type { Wedding } from '@/types/wedding';
import type { CanvaLayer } from './canva-scene';
import { parseDressCodeValue } from './dress-code';

function faqItems(wedding: Wedding): { question: string; answer: string }[] {
    try {
        const value: unknown = typeof wedding.faq_items === 'string' ? JSON.parse(wedding.faq_items) : wedding.faq_items;
        return Array.isArray(value) ? value.filter((item): item is { question: string; answer: string } =>
            Boolean(item && typeof item.question === 'string' && typeof item.answer === 'string')) : [];
    } catch { return []; }
}

/** Distribute editable prose across the reference's measured text boxes. */
export function referenceContent(layer: CanvaLayer, wedding: Wedding): string {
    const content = layer.content;
    if (!content) return '';
    const [field, index, part] = content.field.split('.');
    const notes = faqItems(wedding);
    let text = '';
    switch (field) {
        case 'welcome':
            text = 'We are delighted to celebrate this new chapter with the people we love. Join us for a day filled with good company, happy moments and memories to keep. Explore our plans for the celebration, find the details for your visit, and let us know if you can be there. We look forward to sharing this day with you.';
            break;
        case 'story': text = wedding.story || ''; break;
        case 'quote': text = wedding.quote || ''; break;
        case 'contact': text = wedding.contact_person || ''; break;
        case 'faq': text = notes[Number(index)]?.[part === 'question' ? 'question' : 'answer'] || ''; break;
        case 'dressCode': text = wedding.dress_code ? parseDressCodeValue(wedding.dress_code, wedding.motif_color).guests.attire : ''; break;
        case 'children': text = notes.find(note => /child|kids|adults/i.test(note.question))?.answer || ''; break;
        case 'travel': {
            const pattern = index === 'car' ? /car|parking|driv/i : index === 'stay' ? /hotel|stay|accommodation/i : /taxi|transport|travel|flight/i;
            text = notes.find(note => pattern.test(note.question))?.answer || (index === 'car' ? wedding.venue_address || '' : '');
            break;
        }
        case 'venue': {
            const reception = index === 'reception';
            const name = reception ? wedding.reception_venue_name || '' : wedding.venue_name || '';
            text = reception ? name : [wedding.wedding_time, name].filter(Boolean).join(' · ');
            break;
        }
        case 'venueBlock': {
            const reception = index === 'reception';
            const name = reception ? wedding.reception_venue_name || '' : wedding.venue_name || '';
            const address = reception ? wedding.reception_venue_address || '' : wedding.venue_address || '';
            text = [reception ? name : [wedding.wedding_time, name].filter(Boolean).join(' · '), address].filter(Boolean).join('\n');
            break;
        }
        case 'address': {
            const address = index === 'reception' ? wedding.reception_venue_address || '' : wedding.venue_address || '';
            const parts = address.split(',').map(value => value.trim()).filter(Boolean);
            text = part === 'first' ? parts[0] || '' : part === 'rest' ? parts.slice(1).join(', ') : address;
            break;
        }
        case 'program': {
            const line = (wedding.program_timeline || '').split('\n').filter(value => value.trim())[Number(index)];
            const match = line?.trim().match(/^(\d{1,2}(?::\d{2})?(?:\s?[apAP][mM])?)\s*[-–|:•]\s*(.+)$/);
            const time = match?.[1] || '', event = match?.[2] || line?.trim() || '';
            text = part === 'time' ? time : part === 'event' ? event : [time, event].filter(Boolean).join(part === 'inline' ? ' — ' : '\n');
            break;
        }
        case 'programNote': text = notes.find(note => /arrival|arriv|schedule|timeline/i.test(note.question))?.answer || ''; break;
        case 'gift':
            text = 'Celebrating together is what matters most to us. If you would like to give a gift, you can find our registry and contribution details below. Thank you for being part of our celebration and for helping us begin this next chapter together.';
            break;
        case 'reply':
            text = wedding.is_thank_you_mode
                ? wedding.thank_you_message || 'Thank you for celebrating with us!'
                : 'We would love to know if you can join us. Please use our reply form to confirm your attendance and share any dietary needs or allergies. Your response will help us prepare a wonderful celebration for everyone.';
            break;
        case 'replyPrompt': text = wedding.is_thank_you_mode ? 'Thank you for celebrating with us' : 'Kindly let us know if you can join us'; break;
        case 'replyCaption': text = wedding.is_thank_you_mode ? wedding.thank_you_message || '' : 'we would love to celebrate with you'; break;
        case 'closing': text = wedding.is_thank_you_mode ? wedding.thank_you_message || 'Thank you for celebrating with us!' : 'We look forward to celebrating with you!'; break;
    }
    if (!content.range) return text;
    const words = text.trim().split(/\s+/).filter(Boolean);
    return words.slice(Math.round(words.length * content.range[0]), Math.round(words.length * content.range[1])).join(' ');
}
