import { describe, expect, it } from 'vitest';
import { assertExistingContainer, restrictContainerCreate } from './localDockerProxy.js';

const project = 'fixture-local';
const labels = { 'com.supabase.cli.project': project };

describe('publicação explícita em loopback antes do daemon', () => {
  it('substitui todo bind, inclusive IPv6/global/ausente', () => {
    const input = { Labels: labels, HostConfig: { PortBindings: {
      '5432/tcp': [{ HostIp: '0.0.0.0', HostPort: '15422' }, { HostIp: '::', HostPort: '15422' }],
      '8000/tcp': [{ HostPort: '15421' }],
    } } };
    const output = restrictContainerCreate(input, project);
    expect(Object.values(output.HostConfig.PortBindings).flat().map((binding) => binding.HostIp))
      .toEqual(['127.0.0.1', '127.0.0.1', '127.0.0.1']);
  });
  it.each([
    null, [], {}, { Labels: { 'com.supabase.cli.project': 'other' } },
    { Labels: labels, HostConfig: { PublishAllPorts: true } },
    { Labels: labels, HostConfig: { NetworkMode: 'host' } },
    { Labels: labels, HostConfig: { NetworkMode: 'container:other' } },
    { Labels: labels, HostConfig: { PortBindings: { '5432/tcp': null } } },
  ])('recusa criação insegura %j', (input) => {
    expect(() => restrictContainerCreate(input, project)).toThrow();
  });
  it.each(['0.0.0.0', '::', '', undefined])('recusa reutilização de bind %s', (HostIp) => {
    expect(() => assertExistingContainer({ Config: { Labels: labels }, HostConfig: {
      PortBindings: { '5432/tcp': [{ HostIp, HostPort: '15422' }] },
    } }, project)).toThrow();
  });
  it('permite somente container existente pertencente ao projeto com bind seguro', () => {
    expect(() => assertExistingContainer({ Config: { Labels: labels }, HostConfig: {
      PortBindings: { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '15422' }] },
    } }, project)).not.toThrow();
  });
});
