import { describe, expect, it } from 'vitest';
import { inviteLink, readInvite } from './invite';

describe('Einladungslink', () => {
  const back = (link: string) => readInvite(link.split('#')[1]);

  it('trägt Code und Namen und kommt genauso wieder an', () => {
    expect(back(inviteLink('https://pegel.example/', 'ABC123', 'Jörg & Ayşe'))).toEqual({ code: 'ABC123', from: 'Jörg & Ayşe' });
    expect(back(inviteLink('https://pegel.example/', 'ABC123', '  '))).toEqual({ code: 'ABC123', from: null });
  });

  it('nimmt nur echte Einladungen an und kürzt fremde Namen', () => {
    expect(readInvite('/pegel')).toBeNull();
    expect(readInvite('/lobby')).toBeNull();
    expect(readInvite('/lobby?code=<b>')).toBeNull();
    expect(readInvite(undefined)).toBeNull();
    expect(readInvite(`/lobby?code=ABC123&von=${'x'.repeat(200)}`)?.from).toHaveLength(24);
  });
});
