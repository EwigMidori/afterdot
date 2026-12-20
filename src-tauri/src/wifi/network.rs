use super::Failure;
use std::net::{IpAddr, Ipv4Addr};

pub(super) struct Network {
    pub(super) ip: Ipv4Addr,
    pub(super) mask: u32,
}

impl Network {
    pub(super) fn allows(&self, peer: IpAddr) -> bool {
        let IpAddr::V4(ip) = peer else {
            return false;
        };
        (ip.is_private() || ip.is_loopback()) && (ip.to_bits() ^ self.ip.to_bits()) & self.mask == 0
    }
}

#[cfg(any(target_os = "ios", test))]
#[derive(Default)]
struct Interfaces {
    selected: Option<Network>,
    has_ipv4: bool,
}

#[cfg(any(target_os = "ios", test))]
impl Interfaces {
    fn consider(&mut self, ip: Ipv4Addr, mask: u32, wifi: bool) {
        self.has_ipv4 = true;
        if !ip.is_private() || mask == 0 || mask.leading_ones() != mask.count_ones() {
            return;
        }
        if wifi || self.selected.is_none() {
            self.selected = Some(Network { ip, mask });
        }
    }

    fn finish(self, error: i32) -> Result<Network, Failure> {
        self.selected.ok_or_else(|| {
            if error != 0 {
                Failure::Route {
                    source: std::io::Error::from_raw_os_error(error),
                }
            } else if self.has_ipv4 {
                Failure::NoPrivateIpv4
            } else {
                Failure::Offline
            }
        })
    }
}

#[cfg(target_os = "ios")]
pub(super) fn route() -> Result<Network, Failure> {
    use std::ffi::c_void;
    unsafe extern "C" {
        fn afterdot_interfaces(
            context: *mut c_void,
            visit: unsafe extern "C" fn(*mut c_void, u32, u32, bool),
        ) -> i32;
    }
    unsafe extern "C" fn visit(context: *mut c_void, ip: u32, mask: u32, wifi: bool) {
        // SAFETY: the synchronous enumerator passes our exclusive pointer back unchanged.
        let interfaces = unsafe { &mut *context.cast::<Interfaces>() };
        interfaces.consider(Ipv4Addr::from_bits(ip), mask, wifi);
    }
    let mut interfaces = Interfaces::default();
    // SAFETY: interfaces stays live throughout the call and C retains no pointers.
    let error = unsafe { afterdot_interfaces(std::ptr::from_mut(&mut interfaces).cast(), visit) };
    interfaces.finish(error)
}

#[cfg(not(target_os = "ios"))]
pub(super) fn route() -> Result<Network, Failure> {
    // UDP connect asks for a default route without sending packets.
    let route_error = |source| Failure::Route { source };
    let socket = std::net::UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).map_err(route_error)?;
    socket
        .connect((Ipv4Addr::new(192, 0, 2, 1), 9))
        .map_err(route_error)?;
    match socket.local_addr().map_err(route_error)?.ip() {
        IpAddr::V4(ip) if ip.is_private() => Ok(Network { ip, mask: 0 }),
        _ => Err(Failure::Offline),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefers_wifi_without_a_default_route_and_limits_peers_to_its_subnet() {
        let mut interfaces = Interfaces::default();
        let wifi = Ipv4Addr::new(172, 20, 10, 4);
        let wired = Ipv4Addr::new(10, 0, 0, 2);
        interfaces.consider(wired, 0xffffff00, false);
        interfaces.consider(wifi, 0xfffffff0, true);
        interfaces.consider(wired, 0xffffff00, false);
        let network = interfaces.finish(0).unwrap();
        assert_eq!(network.ip, wifi);
        assert!(network.allows("172.20.10.14".parse().unwrap()));
        assert!(!network.allows("172.20.10.17".parse().unwrap()));
        assert!(!network.allows(wired.into()));
        assert!(!network.allows("::1".parse().unwrap()));
    }

    #[test]
    fn rejects_fake_addresses_and_invalid_masks_and_reports_lookup_errors() {
        let mut interfaces = Interfaces::default();
        for ip in ["198.18.0.1", "100.64.0.1", "192.0.2.1", "169.254.0.2"] {
            interfaces.consider(ip.parse().unwrap(), 0xffffff00, true);
        }
        for mask in [0, 0xff00ff00] {
            interfaces.consider(Ipv4Addr::new(192, 168, 1, 1), mask, true);
        }
        assert!(matches!(interfaces.finish(0), Err(Failure::NoPrivateIpv4)));
        assert!(matches!(
            Interfaces::default().finish(0),
            Err(Failure::Offline)
        ));
        assert!(matches!(
            Interfaces::default().finish(1),
            Err(Failure::Route { .. })
        ));
    }
}
