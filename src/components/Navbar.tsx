'use client';

import Image from 'next/image';
import { useSession } from 'next-auth/react'; // v5 compatible
import { usePathname } from 'next/navigation';
import { Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { BoxArrowRight, Lock, PersonFill, PersonPlusFill, Search, Bookmark, Calendar } from 'react-bootstrap-icons';

const NavBar: React.FC = () => {
  const { data: session, status } = useSession();
  const pathName = usePathname();
  if (status === 'loading') return null;
  const currentUser = session?.user?.email;
  //  const role = session?.user?.role;

  const dropdownTitle = (label?: string | null) => (
    <>
      <span>{label}</span>
      <span className="login-avatar">
        <PersonFill />
      </span>
    </>
  );

  return (
    <Navbar bg="dark" data-bs-theme="dark" expand="lg" className="navbar">
      <Container>
        <Navbar.Brand href="/" className="navbar-brand">
          {/* the "on-dark" version, made for dark green backgrounds */}
          <Image src="/ebicsa-logo-on-dark.svg" width={32} height={32} alt="" />
          EBICSA
        </Navbar.Brand>
        <Navbar.Toggle aria-controls="basic-navbar-nav" />
        <Navbar.Collapse id="basic-navbar-nav">
          <Nav className="ms-auto align-items-lg-center gap-lg-4">
            {currentUser && (
              <>
                <Nav.Link id="courses-nav" href="/courses" active={pathName === '/courses'}>
                  <Search className="nav-icon" />
                  Courses
                </Nav.Link>
                <Nav.Link id="schedule-builder-nav" href="/schedule-builder" active={pathName === '/schedule-builder'}>
                  <Calendar className="nav-icon" />
                  Schedule Builder
                </Nav.Link>
                <Nav.Link id="my-schedules-nav" href="/my-schedules" active={pathName === '/my-schedules'}>
                  <Bookmark className="nav-icon" />
                  My Schedules
                </Nav.Link>
              </>
            )}
          </Nav>
          <Nav className="ms-lg-4">
            {session ? (
              <NavDropdown id="login-dropdown" className="login-dropdown" title={dropdownTitle(currentUser)} align="end">
                <NavDropdown.Item id="login-dropdown-sign-out" href="/api/auth/signout">
                  <BoxArrowRight />
                  Sign Out
                </NavDropdown.Item>
                <NavDropdown.Item id="login-dropdown-change-password" href="/auth/change-password">
                  <Lock />
                  Change Password
                </NavDropdown.Item>
                <NavDropdown.Item id="login-dropdown-profile" href="/profile">
                  <PersonFill />
                  Profile
                </NavDropdown.Item>
              </NavDropdown>
            ) : (
              <NavDropdown id="login-dropdown" className="login-dropdown" title={dropdownTitle('Login')} align="end">
                <NavDropdown.Item id="login-dropdown-sign-in" href="/auth/signin">
                  <PersonFill />
                  Sign in
                </NavDropdown.Item>
                <NavDropdown.Item id="login-dropdown-sign-up" href="/auth/signup">
                  <PersonPlusFill />
                  Sign up
                </NavDropdown.Item>
              </NavDropdown>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
};

export default NavBar;