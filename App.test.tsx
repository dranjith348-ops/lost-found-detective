import {describe,it,expect} from 'vitest';import{render,screen}from'@testing-library/react';import App from './App';
describe('Lost & Found Detective',()=>{it('shows the brand and report actions',()=>{render(<App/>);expect(screen.getAllByText(/Lost & Found Detective/i).length).toBeGreaterThan(0);expect(screen.getByRole('button',{name:/Report lost/i})).toBeInTheDocument()})});
