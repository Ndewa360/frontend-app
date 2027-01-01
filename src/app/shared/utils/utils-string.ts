import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Currency, RoomType } from "src/app/shared/store"

export class UtilsString
{
    /** Type d'unité dans la langue affichée. */
    static getStringOfRoomType(roomType:RoomType)
    {
        const english = appLocale() !== 'fr-FR';
        switch(roomType)
        {
            case RoomType.STUDIO:
                return "Studio";
            case RoomType.SIMPLE_APARTMENT:
                return english ? "Apartment" : "Appartement";
            case RoomType.FURNISHED_APARTMENT:
                return english ? "Furnished apartment" : "Appartement meublé";
            default:
                return english ? "Room" : "Chambre";
        }
    }

    static getCurrencySymbol(currency:Currency)
    {
        switch(currency)
        {
            case Currency.XOF:
                return "CFA";
            case Currency.USD:
                return "$";
            case Currency.EUR:
                return "€";
            case Currency.XAF:
                return "FCFA";
            default:
                return "CFA";
        }
    }

    static getDefaultCurrency()
    {
        return UtilsString.getCurrencySymbol(Currency.XAF);
    }

    static capitalizedFirstLetter(word:string)
    {
        if(!word) return word;
        const firstLetter = word.charAt(0)
        return `${firstLetter.toUpperCase()}${ word.slice(1)}`
    }

    static getListOfMonth()
    {
        return Array.from(Array(12).keys()).map((item)=>new Date(2024, item).toLocaleString(appLocale(), { month: 'long' })).map((month)=>this.capitalizedFirstLetter(month))
    }
}