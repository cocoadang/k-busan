import { SiteLayout } from '../../packages/web/SiteLayout';
import { mount } from '../../packages/web/mount';
import { Phase3Dashboard } from './screens/Phase3Dashboard';
import '../../src/index.css';

mount(<SiteLayout page="redevelopment"><Phase3Dashboard /></SiteLayout>);
