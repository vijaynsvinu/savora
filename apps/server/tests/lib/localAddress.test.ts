import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';

import {
  chooseLanAddress,
  chooseLocalUrl,
  detectLanAddress,
  getLocalHostname,
  getTypedAddress,
} from '../../src/lib/localAddress';

function adapter(address: string, internal = false): NetworkInterfaceInfo[] {
  return [
    {
      address,
      family: 'IPv4',
      internal,
      netmask: '255.255.255.0',
      mac: '00:00:00:00:00:00',
      cidr: `${address}/24`,
    },
  ];
}

describe('chooseLanAddress', () => {
  it('takes the address of the default route', () => {
    const interfaces = {
      Ethernet: adapter('192.168.1.5'),
      'Wi-Fi': adapter('10.0.0.7'),
    };

    expect(chooseLanAddress('10.0.0.7', interfaces)).toBe('10.0.0.7');
  });

  it('passes over virtual adapters and VPNs, even as the default route', () => {
    const interfaces = {
      'vEthernet (WSL)': adapter('172.20.0.1'),
      'VirtualBox Host-Only Network': adapter('192.168.56.1'),
      tailscale0: adapter('10.9.9.9'),
      docker0: adapter('172.17.0.1'),
      'br-1a2b': adapter('172.18.0.1'),
      'Wi-Fi': adapter('10.0.0.7'),
    };

    expect(chooseLanAddress('10.9.9.9', interfaces)).toBe('10.0.0.7');
  });

  it('passes over other VPNs and virtual bridges', () => {
    const interfaces = {
      wg0: adapter('10.8.0.2'),
      virbr0: adapter('192.168.122.1'),
      vboxnet0: adapter('192.168.56.1'),
      podman0: adapter('10.88.0.1'),
      ppp0: adapter('10.64.0.2'),
      utun3: adapter('10.9.0.2'),
      eth0: adapter('10.0.0.7'),
    };

    expect(chooseLanAddress('10.8.0.2', interfaces)).toBe('10.0.0.7');
  });

  it('takes a Hyper-V adapter when it is how the PC reaches the network', () => {
    const interfaces = {
      'vEthernet (External Switch)': adapter('192.168.1.20'),
      Ethernet: adapter('10.0.0.7'),
    };

    expect(chooseLanAddress('192.168.1.20', interfaces)).toBe('192.168.1.20');
    // Without a route, a plain adapter comes first
    expect(chooseLanAddress(null, interfaces)).toBe('10.0.0.7');
    expect(
      chooseLanAddress(null, {
        'vEthernet (External Switch)': adapter('192.168.1.20'),
      }),
    ).toBe('192.168.1.20');
  });

  it('prefers a home router range when there is no route', () => {
    const interfaces = {
      eth0: adapter('10.0.0.7'),
      eth1: adapter('192.168.1.5'),
    };

    expect(chooseLanAddress(null, interfaces)).toBe('192.168.1.5');
  });

  it('gives nothing without a private address', () => {
    const interfaces = {
      lo: adapter('127.0.0.1', true),
      eth0: adapter('8.8.8.8'),
      'Wi-Fi': adapter('169.254.1.1'),
    };

    expect(chooseLanAddress('8.8.8.8', interfaces)).toBeNull();
  });

  it('asks this computer without failing', async () => {
    const found = await detectLanAddress();

    expect(found === null || /^(10|172|192)\./.test(found)).toBe(true);
  });
});

describe('getLocalHostname', () => {
  it('keeps a name or address another device could use', () => {
    expect(getLocalHostname('http://192.168.1.10:3000')).toBe('192.168.1.10');
    expect(getLocalHostname('http://10.0.0.5')).toBe('10.0.0.5');
    expect(getLocalHostname('http://172.20.1.1:3000')).toBe('172.20.1.1');
    expect(getLocalHostname('http://savora-pc:3000')).toBe('savora-pc');
    expect(getLocalHostname('https://savora-pc.local')).toBe('savora-pc.local');
  });

  it('leaves out the computer itself and public names', () => {
    for (const origin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://[::1]:3000',
      'https://savora.example.com',
      'http://8.8.8.8',
      'http://172.32.0.1',
      'nonsense',
    ]) {
      expect(getLocalHostname(origin)).toBeNull();
    }
  });
});

describe('chooseLocalUrl', () => {
  const base = {
    setting: null,
    detected: null,
    requestOrigin: 'https://savora.example.com',
    httpsPort: 3444,
  };

  it('uses the typed address, then the found one, then the one being used', () => {
    const all = {
      ...base,
      setting: 'http://192.168.1.10:3000',
      detected: '192.168.1.20',
      requestOrigin: 'https://192.168.1.30:3444',
    };

    expect(chooseLocalUrl(all)).toBe('https://192.168.1.10:3444');
    expect(chooseLocalUrl({ ...all, setting: '' })).toBe(
      'https://192.168.1.20:3444',
    );
    expect(chooseLocalUrl({ ...all, setting: null, detected: null })).toBe(
      'https://192.168.1.30:3444',
    );
  });

  it('ignores a typed address that means the computer itself', () => {
    for (const setting of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://0.0.0.0:3000',
      'http://[::1]:3000',
    ]) {
      expect(
        chooseLocalUrl({ ...base, setting, detected: '192.168.1.20' }),
      ).toBe('https://192.168.1.20:3444');
    }
  });

  it('keeps a computer name that only starts like a loopback one', () => {
    expect(
      chooseLocalUrl({ ...base, setting: 'http://localhost-pc:3000' }),
    ).toBe('https://localhost-pc:3444');
  });

  it('gives nothing when only a public name is known', () => {
    expect(chooseLocalUrl(base)).toBeNull();
  });
});

describe('getTypedAddress', () => {
  const interfaces = { 'Wi-Fi': adapter('192.168.1.20') };

  it('takes the typed address only when it is this computer', () => {
    expect(getTypedAddress('http://192.168.1.20:3000', interfaces)).toBe(
      '192.168.1.20',
    );
    expect(getTypedAddress('http://192.168.1.99', interfaces)).toBeNull();
    expect(getTypedAddress('https://savora-pc', interfaces)).toBeNull();
    expect(getTypedAddress(null, interfaces)).toBeNull();
  });
});
