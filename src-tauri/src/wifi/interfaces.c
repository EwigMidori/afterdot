#include <arpa/inet.h>
#include <errno.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <stdbool.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/sockio.h>
#include <unistd.h>

// Apple TN3179: interface names and the Internet default route don't identify
// infrastructure Wi-Fi. Ask Darwin for each interface's functional type.
int afterdot_interfaces(void *context, void (*visit)(void *, uint32_t, uint32_t, bool)) {
    struct ifaddrs *list = NULL;
    if (getifaddrs(&list) < 0) return errno;
    int fd = socket(AF_INET, SOCK_DGRAM, 0);
    if (fd < 0) {
        int error = errno;
        freeifaddrs(list);
        return error;
    }
    int error = 0;
    for (struct ifaddrs *it = list; it; it = it->ifa_next) {
        if (!it->ifa_addr || it->ifa_addr->sa_family != AF_INET || !it->ifa_netmask ||
            !(it->ifa_flags & IFF_UP) || !(it->ifa_flags & IFF_RUNNING) ||
            (it->ifa_flags & (IFF_LOOPBACK | IFF_POINTOPOINT))) continue;

        struct ifreq request = {0};
        strlcpy(request.ifr_name, it->ifa_name, sizeof(request.ifr_name));
        if (ioctl(fd, SIOCGIFFUNCTIONALTYPE, &request) < 0) {
            error = errno;
            continue;
        }
        uint32_t type = request.ifr_ifru.ifru_functional_type;
        bool wifi = type == IFRTYPE_FUNCTIONAL_WIFI_INFRA;
        if (!wifi && type != IFRTYPE_FUNCTIONAL_WIRED) continue;

        const struct sockaddr_in *address = (const struct sockaddr_in *)it->ifa_addr;
        const struct sockaddr_in *mask = (const struct sockaddr_in *)it->ifa_netmask;
        visit(context, ntohl(address->sin_addr.s_addr), ntohl(mask->sin_addr.s_addr), wifi);
    }
    close(fd);
    freeifaddrs(list);
    return error;
}
